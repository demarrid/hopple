import { and, eq } from "drizzle-orm";

import { db, query } from "@/lib/db";
import { guess, hint, mergeGuestGame, reveal, type GuestGame, type GuessResult } from "@/lib/hopple/game";
import { hoppleResults } from "@/lib/schema";

/**
 * Signed-in players' hopple games live on the server, so the leaderboard
 * counts the guesses that were actually made. Guests keep theirs in the
 * browser and are not ranked.
 */

type Row = typeof hoppleResults.$inferSelect;

async function load(day: string, userId: string): Promise<Row | null> {
    const database = await db();
    const [row] = await database
        .select()
        .from(hoppleResults)
        .where(and(eq(hoppleResults.day, day), eq(hoppleResults.userId, userId)))
        .limit(1);
    return row ?? null;
}

/** The player's row for the day, made on first use. One read once it exists, which is almost always. */
async function ensure(day: string, userId: string): Promise<Row> {
    const existing = await load(day, userId);
    if (existing) return existing;
    const database = await db();
    const [created] = await database.insert(hoppleResults).values({ day, userId }).onConflictDoNothing().returning();
    return created ?? (await load(day, userId))!;
}

function toState(day: string, row: Pick<Row, "guesses" | "hints" | "solvedAt" | "gaveUp"> | null): HoppleState {
    const done = Boolean(row?.solvedAt || row?.gaveUp);
    return {
        guesses: (row?.guesses ?? []) as GuessResult[],
        hints: (row?.hints ?? []) as GuessResult[],
        solved: Boolean(row?.solvedAt),
        gaveUp: Boolean(row?.gaveUp),
        answer: done ? reveal(day) : null,
    };
}

export type HoppleState = {
    guesses: GuessResult[];
    hints: GuessResult[];
    solved: boolean;
    gaveUp: boolean;
    answer: ReturnType<typeof reveal> | null;
};

export async function stateFor(day: string, userId: string): Promise<HoppleState> {
    return toState(day, await load(day, userId));
}

export async function recordGuess(day: string, userId: string | null, raw: string) {
    const result = guess(day, raw);
    if (!result || !userId) return { result, solved: result?.rank === 1 };
    const row = await ensure(day, userId);
    const finished = Boolean(row.solvedAt || row.gaveUp);
    const already = (row.guesses as GuessResult[]).some((g) => g.name === result.name);
    if (!finished && !already) {
        const database = await db();
        await database
            .update(hoppleResults)
            .set({
                guesses: [...(row.guesses as GuessResult[]), result],
                ...(result.rank === 1 ? { solvedAt: new Date() } : {}),
            })
            .where(and(eq(hoppleResults.day, day), eq(hoppleResults.userId, userId)));
    }
    return { result, solved: result.rank === 1 };
}

export async function recordHint(day: string, userId: string | null, best: number | null, seen: string[]) {
    if (!userId) return hint(day, best, seen);
    const row = await ensure(day, userId);
    const known = [...(row.guesses as GuessResult[]), ...(row.hints as GuessResult[])];
    const bestKnown = known.reduce<number | null>((b, g) => (b === null || g.rank < b ? g.rank : b), null);
    const result = hint(day, bestKnown, known.map((g) => g.name));
    if (result && !row.solvedAt && !row.gaveUp) {
        const database = await db();
        await database
            .update(hoppleResults)
            .set({ hints: [...(row.hints as GuessResult[]), result] })
            .where(and(eq(hoppleResults.day, day), eq(hoppleResults.userId, userId)));
    }
    return result;
}

/** Moves a game played signed out on some browser into the account, then returns the account's game. */
export async function importGuestGame(day: string, userId: string, local: GuestGame): Promise<HoppleState> {
    const row = await ensure(day, userId);
    const merged = mergeGuestGame(
        day,
        { guesses: row.guesses as GuessResult[], hints: row.hints as GuessResult[], solved: Boolean(row.solvedAt), gaveUp: row.gaveUp },
        local,
    );
    if (!merged) return toState(day, row);
    const update = {
        guesses: merged.guesses,
        hints: merged.hints,
        gaveUp: merged.gaveUp,
        ...(merged.solved ? { solvedAt: new Date() } : {}),
    };
    const database = await db();
    await database
        .update(hoppleResults)
        .set(update)
        .where(and(eq(hoppleResults.day, day), eq(hoppleResults.userId, userId)));
    return toState(day, { ...row, ...update });
}

export async function giveUp(day: string, userId: string | null) {
    if (userId) {
        const row = await ensure(day, userId);
        if (!row.solvedAt && !row.gaveUp) {
            const database = await db();
            await database
                .update(hoppleResults)
                .set({ gaveUp: true })
                .where(and(eq(hoppleResults.day, day), eq(hoppleResults.userId, userId)));
        }
    }
    return reveal(day);
}

export async function hoppleLeaderboard(day: string) {
    const rows = await query<{ name: string; guesses: number; hints: number; solved_at: string }>(
        `SELECT u.display_name AS name, jsonb_array_length(h.guesses) AS guesses,
                jsonb_array_length(h.hints) AS hints, h.solved_at
         FROM hopple_results h JOIN users u ON u.id = h.user_id
         WHERE h.day = $1 AND h.solved_at IS NOT NULL AND NOT h.gave_up
         ORDER BY jsonb_array_length(h.guesses) + 2 * jsonb_array_length(h.hints), h.solved_at
         LIMIT 50`,
        [day],
    );
    return rows.map((r, i) => ({ rank: i + 1, name: r.name, guesses: Number(r.guesses), hints: Number(r.hints) }));
}
