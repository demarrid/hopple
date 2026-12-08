import { examplesFor, isWord, pickPrompt } from "@/lib/wormparty/dictionary";

/**
 * Wormparty: a word-bomb party game, with a worm.
 *
 * Players take turns. Each turn shows a prompt -- a few letters -- and the
 * player whose turn it is must type a real word containing them that nobody
 * has used this game. A worm is burrowing toward whoever holds the turn: its
 * fuse is hidden, starts afresh after every correct word, and when it runs out
 * the holder loses a life. Last one standing wins. Use every letter of the bonus alphabet and
 * you grow a life back.
 *
 * Everything here is pure: (state, action, time) -> state. lib/wormparty/store.ts
 * persists it; the HTTP routes call into that.
 */

export const BONUS_ALPHABET = "abcdefghijlmnopqrstuv".split("");
export const MAX_PLAYERS = 12;

export type Settings = {
    startLives: number;
    maxLives: number;
    /** Shortest time anybody gets when the worm is handed to them, in seconds. */
    minTurnSeconds: number;
    /** Each turn's hidden fuse is drawn from this range, in seconds. */
    fuseMin: number;
    fuseMax: number;
};

export const DEFAULT_SETTINGS: Settings = { startLives: 2, maxLives: 3, minTurnSeconds: 5, fuseMin: 10, fuseMax: 20 };

export type Player = {
    id: string;
    name: string;
    lives: number;
    letters: string[];
    words: number;
    lastSeen: number;
    joinedAt: number;
};

export type LogEntry =
    | { at: number; kind: "word"; playerId: string; word: string; prompt: string; bonusLife?: boolean }
    | { at: number; kind: "boom"; playerId: string; prompt: string; examples: string[]; out: boolean }
    | { at: number; kind: "join" | "leave"; playerId: string; name: string }
    | { at: number; kind: "start" }
    | { at: number; kind: "win"; playerId: string | null };

export type Turn = {
    playerId: string;
    prompt: string;
    /** When the worm gets whoever holds it. Hidden from clients. */
    fuseEndsAt: number;
    startedAt: number;
    /** When this worm's fuse was lit; it is handed on with the turn. Missing in rooms saved before it existed. */
    wormBornAt?: number;
    /** How many times this prompt has beaten somebody. */
    failures: number;
    /** Who this prompt has beaten. Once it has beaten everyone still in, it is swapped for a new one. */
    failedBy?: string[];
    typing: string;
    /** Last rejected attempt on this turn, so everybody sees it shake. */
    rejected: { word: string; reason: string; at: number } | null;
};

export type RoomState = {
    code: string;
    hostId: string;
    status: "lobby" | "playing" | "over";
    settings: Settings;
    players: Player[];
    /** Ids of players still in the current game (subset of players, in turn order). */
    alive: string[];
    turn: Turn | null;
    used: string[];
    wordsPlayed: number;
    winnerId: string | null;
    /** Started with one player: practice against the worm until you're out. */
    solo: boolean;
    log: LogEntry[];
    createdAt: number;
};

export type Action =
    | { type: "join"; name: string }
    | { type: "leave" }
    | { type: "start" }
    | { type: "again" }
    | { type: "type"; text: string }
    | { type: "submit"; word: string }
    | { type: "settings"; settings: Partial<Settings> }
    | { type: "ping" };

export type Outcome = { state: RoomState; changed: boolean; error?: string };

const LOG_LIMIT = 40;
/** In the lobby, players who stop polling for this long are dropped. */
const LOBBY_IDLE_MS = 30_000;
/** Pause after the worm strikes before the next turn's clock matters. */
const BOOM_PAUSE_MS = 1_800;

export function newRoom(code: string, hostId: string, now: number): RoomState {
    return {
        code,
        hostId,
        status: "lobby",
        settings: { ...DEFAULT_SETTINGS },
        players: [],
        alive: [],
        turn: null,
        used: [],
        wordsPlayed: 0,
        winnerId: null,
        solo: false,
        log: [],
        createdAt: now,
    };
}

function clone(state: RoomState): RoomState {
    return structuredClone(state);
}

function push(state: RoomState, entry: LogEntry) {
    state.log.push(entry);
    if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

function fuse(state: RoomState, from: number, random: () => number): number {
    const { fuseMin, fuseMax } = state.settings;
    return from + (fuseMin + random() * (fuseMax - fuseMin)) * 1000;
}

/** The next player in seat order after `afterId` who is still in. */
function nextAlive(state: RoomState, afterId: string): string | null {
    if (!state.alive.length) return null;
    const seats = state.players.map((p) => p.id);
    const from = seats.indexOf(afterId);
    for (let step = 1; step <= seats.length; step++) {
        const id = seats[(from + step + seats.length) % seats.length]!;
        if (state.alive.includes(id)) return id;
    }
    return state.alive[0]!;
}

function endIfDecided(state: RoomState, now: number): boolean {
    // A solo game runs until its one player is out; otherwise last one standing wins.
    const decided = state.alive.length === 0 || (state.alive.length === 1 && !state.solo);
    if (!decided) return false;
    state.status = "over";
    state.winnerId = state.alive.length === 1 ? state.alive[0]! : null;
    state.turn = null;
    push(state, { at: now, kind: "win", playerId: state.winnerId });
    return true;
}

/**
 * Let the worm do its work: resolve every fuse that has run out by `now`.
 * Called before any action and whenever a client polls, so the room advances
 * even if nobody does anything.
 */
export function tick(input: RoomState, now: number, random: () => number = Math.random): Outcome {
    let state = input;
    let changed = false;

    // Drop lobby players who have gone quiet (closed the tab).
    if (state.status === "lobby") {
        const stale = state.players.filter((p) => now - p.lastSeen > LOBBY_IDLE_MS);
        if (stale.length) {
            state = clone(state);
            changed = true;
            for (const p of stale) removePlayer(state, p.id, now);
        }
    }

    while (state.status === "playing" && state.turn && state.turn.fuseEndsAt <= now) {
        if (!changed) state = clone(state);
        changed = true;
        const turn = state.turn!;
        const victim = state.players.find((p) => p.id === turn.playerId);
        const boomAt = turn.fuseEndsAt;
        if (victim) victim.lives = Math.max(0, victim.lives - 1);
        const out = !victim || victim.lives === 0;
        if (out) state.alive = state.alive.filter((id) => id !== turn.playerId);
        const failedBy = [...new Set([...(turn.failedBy ?? []), turn.playerId])];
        // Everyone still in has had a go at these letters and nobody found a word: new letters.
        const stumped = state.alive.every((id) => failedBy.includes(id));
        const decided = state.alive.length === 0 || (state.alive.length === 1 && !state.solo);
        push(state, {
            at: boomAt,
            kind: "boom",
            playerId: turn.playerId,
            prompt: turn.prompt,
            // Only give answers away once nobody has to play these letters any more.
            examples: stumped || decided ? examplesFor(turn.prompt, new Set(state.used)) : [],
            out,
        });
        if (endIfDecided(state, boomAt)) break;

        const next = nextAlive(state, turn.playerId)!;
        const startsAt = boomAt + BOOM_PAUSE_MS;
        state.turn = {
            playerId: next,
            prompt: stumped ? pickPrompt(state.wordsPlayed, random) : turn.prompt,
            failures: stumped ? 0 : turn.failures + 1,
            failedBy: stumped ? [] : failedBy,
            startedAt: startsAt,
            wormBornAt: startsAt,
            fuseEndsAt: fuse(state, startsAt, random),
            typing: "",
            rejected: null,
        };
    }
    return { state, changed };
}

function removePlayer(state: RoomState, id: string, now: number) {
    const player = state.players.find((p) => p.id === id);
    if (!player) return;
    const holder = state.status === "playing" && state.turn?.playerId === id;
    const next = holder ? nextAlive(state, id) : null;
    state.players = state.players.filter((p) => p.id !== id);
    push(state, { at: now, kind: "leave", playerId: id, name: player.name });
    if (state.status === "playing" && state.alive.includes(id)) {
        state.alive = state.alive.filter((a) => a !== id);
        if (!endIfDecided(state, now) && holder && state.turn && next && next !== id) {
            state.turn = { ...state.turn, playerId: next, typing: "", rejected: null, fuseEndsAt: Math.max(state.turn.fuseEndsAt, now + state.settings.minTurnSeconds * 1000) };
        }
    }
    if (state.hostId === id && state.players.length) state.hostId = state.players[0]!.id;
}

export function cleanName(raw: string): string {
    return raw.replace(/[^\p{L}\p{N} _.'-]/gu, "").trim().slice(0, 20) || "Blue Jay";
}

export function apply(
    input: RoomState,
    actorId: string,
    action: Action,
    now: number,
    random: () => number = Math.random,
): Outcome {
    const ticked = tick(input, now, random);
    const state = ticked.changed ? ticked.state : clone(input);
    const fail = (error: string): Outcome => ({ state: ticked.state, changed: ticked.changed, error });
    const me = state.players.find((p) => p.id === actorId);
    const lastSeen = me?.lastSeen ?? now;
    if (me) me.lastSeen = now;

    switch (action.type) {
        case "ping":
            // Presence only matters in the lobby, and only coarsely: writing it on
            // every poll would wake every other poller every time.
            return { state, changed: ticked.changed || Boolean(me && state.status === "lobby" && now - lastSeen > 10_000) };

        case "join": {
            const name = cleanName(action.name);
            if (me) {
                if (me.name === name) return { state, changed: true };
                me.name = name;
                return { state, changed: true };
            }
            if (state.players.length >= MAX_PLAYERS) return fail("This room is full.");
            const lives = state.status === "lobby" ? state.settings.startLives : 0;
            state.players.push({ id: actorId, name, lives, letters: [], words: 0, lastSeen: now, joinedAt: now });
            if (!state.players.some((p) => p.id === state.hostId)) state.hostId = actorId;
            push(state, { at: now, kind: "join", playerId: actorId, name });
            return { state, changed: true };
        }

        case "leave":
            if (!me) return { state: ticked.state, changed: ticked.changed };
            removePlayer(state, actorId, now);
            return { state, changed: true };

        case "settings": {
            if (actorId !== state.hostId) return fail("Only the host can change settings.");
            if (state.status === "playing") return fail("Not mid-game.");
            const s = { ...state.settings, ...action.settings };
            const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));
            s.startLives = clamp(s.startLives, 1, 5);
            s.maxLives = clamp(Math.max(s.maxLives, s.startLives), 1, 6);
            s.minTurnSeconds = clamp(s.minTurnSeconds, 2, 15);
            s.fuseMin = clamp(s.fuseMin, 5, 60);
            s.fuseMax = clamp(Math.max(s.fuseMax, s.fuseMin + 1), s.fuseMin + 1, 90);
            state.settings = s;
            for (const p of state.players) p.lives = s.startLives;
            return { state, changed: true };
        }

        case "start":
        case "again": {
            if (actorId !== state.hostId) return fail("Only the host can start.");
            if (state.status === "playing") return fail("Already playing.");
            if (!state.players.length) return fail("Nobody is here.");
            for (const p of state.players) {
                p.lives = state.settings.startLives;
                p.letters = [];
                p.words = 0;
            }
            state.solo = state.players.length === 1;
            state.status = "playing";
            state.alive = state.players.map((p) => p.id);
            state.used = [];
            state.wordsPlayed = 0;
            state.winnerId = null;
            push(state, { at: now, kind: "start" });
            const first = state.players[Math.floor(random() * state.players.length)]!;
            const startsAt = now + 2_000;
            state.turn = {
                playerId: first.id,
                prompt: pickPrompt(0, random),
                failures: 0,
                startedAt: startsAt,
                wormBornAt: startsAt,
                fuseEndsAt: fuse(state, startsAt, random),
                typing: "",
                rejected: null,
            };
            return { state, changed: true };
        }

        case "type": {
            if (state.status !== "playing" || state.turn?.playerId !== actorId) return { state: ticked.state, changed: ticked.changed };
            state.turn.typing = action.text.toLowerCase().replace(/[^a-z'-]/g, "").slice(0, 40);
            return { state, changed: true };
        }

        case "submit": {
            if (state.status !== "playing" || !state.turn) return fail("The game isn't running.");
            if (state.turn.playerId !== actorId || !me) return fail("It isn't your turn.");
            const turn = state.turn;
            const word = action.word.toLowerCase().trim();
            const reject = (reason: string): Outcome => {
                turn.rejected = { word, reason, at: now };
                turn.typing = word;
                return { state, changed: true, error: reason };
            };
            if (!/^[a-z]+$/.test(word)) return reject("Letters only.");
            if (!word.includes(turn.prompt)) return reject(`Needs “${turn.prompt.toUpperCase()}”.`);
            if (state.used.includes(word)) return reject("Already used this game.");
            if (!isWord(word)) return reject("Not in the dictionary.");

            state.used.push(word);
            state.wordsPlayed++;
            me.words++;
            let bonusLife = false;
            for (const ch of new Set(word)) {
                if (BONUS_ALPHABET.includes(ch) && !me.letters.includes(ch)) me.letters.push(ch);
            }
            if (BONUS_ALPHABET.every((ch) => me.letters.includes(ch))) {
                me.letters = [];
                if (me.lives < state.settings.maxLives) {
                    me.lives++;
                    bonusLife = true;
                }
            }
            push(state, { at: now, kind: "word", playerId: actorId, word, prompt: turn.prompt, ...(bonusLife ? { bonusLife } : {}) });

            const next = nextAlive(state, actorId)!;
            state.turn = {
                playerId: next,
                prompt: pickPrompt(state.wordsPlayed, random),
                failures: 0,
                startedAt: now,
                // A correct word resets the clock: the next player gets a fresh worm.
                wormBornAt: now,
                fuseEndsAt: Math.max(fuse(state, now, random), now + state.settings.minTurnSeconds * 1000),
                typing: "",
                rejected: null,
            };
            return { state, changed: true };
        }
    }
}

/** What a client may see: everything except the worm's hidden fuse. */
export function publicView(state: RoomState, version: number, viewerId: string) {
    return {
        version,
        code: state.code,
        hostId: state.hostId,
        status: state.status,
        settings: state.settings,
        players: state.players.map(({ lastSeen: _l, ...p }) => ({ ...p, alive: state.alive.includes(p.id) })),
        turn: state.turn
            ? {
                  playerId: state.turn.playerId,
                  prompt: state.turn.prompt,
                  startedAt: state.turn.startedAt,
                  wormBornAt: state.turn.wormBornAt ?? state.turn.startedAt,
                  typing: state.turn.typing,
                  rejected: state.turn.rejected,
              }
            : null,
        wordsPlayed: state.wordsPlayed,
        winnerId: state.winnerId,
        solo: state.solo,
        log: state.log.slice(-20),
        you: viewerId,
        now: Date.now(),
    };
}

export type RoomView = ReturnType<typeof publicView>;
