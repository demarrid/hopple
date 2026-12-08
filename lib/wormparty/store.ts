import { randomInt } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { cookies } from "next/headers";

import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { rooms } from "@/lib/schema";
import { newId } from "@/lib/text";
import { apply, newRoom, tick, type Action, type Outcome, type RoomState } from "@/lib/wormparty/engine";

/**
 * Rooms in the database, one JSON document each, written with an optimistic
 * version check so two players acting at once cannot clobber each other.
 *
 * Clients long-poll: a GET with the version they have waits until the room
 * moves on (or a timeout), and every wait also lets the worm strike on time,
 * since fuses are resolved lazily by tick().
 */

const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
const ROOM_TTL_MS = 6 * 60 * 60_000;

/** Signed-in players play as themselves; everybody else gets a guest id cookie. */
export async function playerIdentity(): Promise<{ id: string; suggestedName: string | null }> {
    const user = await currentUser();
    if (user) return { id: `u:${user.id}`, suggestedName: user.displayName };
    const store = await cookies();
    let guest = store.get("hopple_guest")?.value;
    if (!guest || !/^[\w-]{10,64}$/.test(guest)) {
        guest = newId();
        store.set("hopple_guest", guest, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 24 * 3600, secure: process.env.NODE_ENV === "production" });
    }
    return { id: `g:${guest}`, suggestedName: null };
}

type Room = { state: RoomState; version: number };

// Wake waiting pollers in this process as soon as a room changes, handing them
// the new state so they need not read it back.
type Waiter = (room: Room) => void;
const waiters = (globalThis as unknown as { wormWaiters?: Map<string, Set<Waiter>> }).wormWaiters ?? new Map<string, Set<Waiter>>();
(globalThis as unknown as { wormWaiters?: Map<string, Set<Waiter>> }).wormWaiters = waiters;

function notify(code: string, room: Room) {
    const set = waiters.get(code);
    if (!set) return;
    waiters.delete(code);
    for (const wake of set) wake(room);
}

/** Sleep up to `ms`, or until a save in this process wakes the room; returns the saved room if so. */
function nap(code: string, ms: number): Promise<Room | null> {
    return new Promise((resolve) => {
        const set = waiters.get(code) ?? new Set();
        waiters.set(code, set);
        const wake: Waiter = (room) => {
            clearTimeout(timer);
            resolve(room);
        };
        const timer = setTimeout(() => {
            set.delete(wake);
            if (!set.size && waiters.get(code) === set) waiters.delete(code);
            resolve(null);
        }, Math.max(0, ms));
        set.add(wake);
    });
}

export async function createRoom(hostId: string): Promise<string> {
    const database = await db();
    // Opportunistic cleanup of abandoned rooms.
    await database.delete(rooms).where(lt(rooms.updatedAt, new Date(Date.now() - ROOM_TTL_MS)));
    for (let attempt = 0; attempt < 20; attempt++) {
        const code = Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
        const inserted = await database
            .insert(rooms)
            .values({ code, state: newRoom(code, hostId, Date.now()), version: 1 })
            .onConflictDoNothing()
            .returning({ code: rooms.code });
        if (inserted.length) return code;
    }
    throw new Error("Could not find a free room code");
}

export async function loadRoom(code: string): Promise<Room | null> {
    const database = await db();
    const [row] = await database.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
    return row ? { state: row.state as RoomState, version: row.version } : null;
}

async function save(code: string, state: RoomState, version: number): Promise<boolean> {
    const database = await db();
    const updated = await database
        .update(rooms)
        .set({ state, version: version + 1, updatedAt: new Date() })
        .where(and(eq(rooms.code, code), eq(rooms.version, version)))
        .returning({ version: rooms.version });
    return updated.length > 0;
}

/** Apply an action (or just let time pass) with retries on version conflicts. */
export async function act(
    code: string,
    actorId: string,
    action: Action | null,
): Promise<{ state: RoomState; version: number; error?: string } | null> {
    for (let attempt = 0; attempt < 8; attempt++) {
        const room = await loadRoom(code);
        if (!room) return null;
        const outcome: Outcome = action ? apply(room.state, actorId, action, Date.now()) : tick(room.state, Date.now());
        if (!outcome.changed) return { state: room.state, version: room.version, error: outcome.error };
        if (await save(room.state.code, outcome.state, room.version)) {
            const saved = { state: outcome.state, version: room.version + 1 };
            notify(room.state.code, saved);
            return { ...saved, error: outcome.error };
        }
        await new Promise((r) => setTimeout(r, 15 + Math.random() * 40));
    }
    return { ...(await loadRoom(code))!, error: "The room is busy; try again." };
}

/** Just the version: the cheap way to ask whether another server instance changed the room. */
async function roomVersion(code: string): Promise<number | null> {
    const database = await db();
    const [row] = await database.select({ version: rooms.version }).from(rooms).where(eq(rooms.code, code)).limit(1);
    return row ? row.version : null;
}

/**
 * How often a waiting poller asks the database whether another server
 * instance changed the room. Saves made in this process wake pollers at once
 * and need no query; this only bounds how stale a cross-instance change can be.
 */
const RECHECK_MS = 1_000;

/**
 * Wait until the room's version passes `since`, up to `timeoutMs`.
 *
 * One full read (and, only if something changed, one write) up front for
 * presence and overdue fuses; after that the wait costs one tiny version
 * query a second, plus a tick exactly when the current fuse runs out, so the
 * worm still strikes on time without every poller re-reading the room.
 */
export async function waitForRoom(code: string, actorId: string, since: number, timeoutMs: number) {
    const deadline = Date.now() + timeoutMs;
    let room: Room | null = await act(code, actorId, { type: "ping" });
    while (room && room.version <= since && Date.now() < deadline) {
        const fuseAt = room.state.status === "playing" && room.state.turn ? room.state.turn.fuseEndsAt : Infinity;
        const woken = await nap(code, Math.min(RECHECK_MS, fuseAt - Date.now(), deadline - Date.now()));
        if (woken) {
            room = woken;
        } else if (Date.now() >= fuseAt) {
            room = await act(code, actorId, null);
        } else if (Date.now() < deadline) {
            const version = await roomVersion(code);
            if (version === null) return null;
            if (version > room.version) room = await act(code, actorId, null);
        }
    }
    return room;
}
