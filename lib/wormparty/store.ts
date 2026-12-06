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

// Wake waiting pollers in this process as soon as a room changes.
type Waiter = () => void;
const waiters = (globalThis as unknown as { wormWaiters?: Map<string, Set<Waiter>> }).wormWaiters ?? new Map<string, Set<Waiter>>();
(globalThis as unknown as { wormWaiters?: Map<string, Set<Waiter>> }).wormWaiters = waiters;

function notify(code: string) {
    const set = waiters.get(code);
    if (!set) return;
    waiters.delete(code);
    for (const wake of set) wake();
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

export async function loadRoom(code: string): Promise<{ state: RoomState; version: number } | null> {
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
            notify(room.state.code);
            return { state: outcome.state, version: room.version + 1, error: outcome.error };
        }
        await new Promise((r) => setTimeout(r, 15 + Math.random() * 40));
    }
    return { ...(await loadRoom(code))!, error: "The room is busy; try again." };
}

/**
 * Wait until the room's version passes `since`, up to `timeoutMs`. Checks the
 * database on a short interval too, because the change may have been made by
 * another server instance that cannot wake us.
 */
export async function waitForRoom(code: string, actorId: string, since: number, timeoutMs: number) {
    const deadline = Date.now() + timeoutMs;
    let first = true;
    while (true) {
        // Polling counts as presence, but only refresh it now and then.
        const room = first ? await act(code, actorId, { type: "ping" }) : await act(code, actorId, null);
        first = false;
        if (!room) return null;
        if (room.version > since || Date.now() >= deadline) return room;
        await new Promise<void>((resolve) => {
            const set = waiters.get(code) ?? new Set();
            waiters.set(code, set);
            const wake = () => {
                clearTimeout(timer);
                resolve();
            };
            const timer = setTimeout(() => {
                set.delete(wake);
                resolve();
            }, Math.min(400, Math.max(0, deadline - Date.now())));
            set.add(wake);
        });
    }
}
