import { and, eq, gte, inArray, sql } from "drizzle-orm";

import { addDays, today } from "@/lib/day";
import { db, query } from "@/lib/db";
import {
    answerKey,
    COMMUNITY_POOL_THRESHOLD,
    DIVE_LENGTH,
    GRACE_SECONDS,
    matchAnswer,
    percentSaid,
    pointsFor,
    rarity,
    REMOVAL_THRESHOLD,
    SECONDS_PER_PROMPT,
    type Rarity,
} from "@/lib/hopkillion/rules";
import { checkAnswer, learnedFor, mergeLearned } from "@/lib/hopkillion/judge";
import { scopeFilter } from "@/lib/hopkillion/subjects";
import { seeded } from "@/lib/rng";
import { courses, dailyDives, divePlays, questions, responses, type Answer } from "@/lib/schema";
import { newId } from "@/lib/text";

/** How long a question sits out after appearing in a dive. */
const COOLDOWN_DAYS = 30;
const MAX_PER_COURSE = 2;

type QuestionRow = typeof questions.$inferSelect;

/**
 * The seven question ids for a day, chosen the first time anyone asks and
 * then fixed. Chosen by a seeded draw over the daily pool, weighted toward
 * well-voted questions, at most two per course, skipping anything used in the
 * last month while the pool allows it.
 */
// A day's dive never changes once chosen, so each process keeps the ids it has
// seen instead of reading them back on every prompt and answer.
const diveCache = (globalThis as unknown as { hoppleDives?: Map<string, string[]> }).hoppleDives ?? new Map<string, string[]>();
(globalThis as unknown as { hoppleDives?: Map<string, string[]> }).hoppleDives = diveCache;

export async function diveQuestionIds(day: string): Promise<string[]> {
    const cached = diveCache.get(day);
    if (cached) return cached;
    const ids = await chooseDive(day);
    if (ids.length) {
        if (diveCache.size > 60) diveCache.clear();
        diveCache.set(day, ids);
    }
    return ids;
}

async function chooseDive(day: string): Promise<string[]> {
    const database = await db();
    const [existing] = await database.select().from(dailyDives).where(eq(dailyDives.day, day)).limit(1);
    if (existing) return existing.questionIds;

    const pool = await database
        .select({ id: questions.id, courseId: questions.courseId, score: questions.score, source: questions.source })
        .from(questions)
        .where(
            and(
                eq(questions.status, "active"),
                sql`(${questions.source} = 'seed' AND ${questions.score} > ${REMOVAL_THRESHOLD})
                    OR (${questions.source} = 'community' AND ${questions.score} >= ${COMMUNITY_POOL_THRESHOLD})`,
            ),
        );

    const recent = await database
        .select({ ids: dailyDives.questionIds })
        .from(dailyDives)
        .where(gte(dailyDives.day, addDays(day, -COOLDOWN_DAYS)));
    const cooling = new Set(recent.flatMap((r) => r.ids));

    const random = seeded(`hopkillion:${day}`);
    const fresh = pool.filter((q) => !cooling.has(q.id));
    const candidates = fresh.length >= DIVE_LENGTH * 2 ? fresh : pool;
    // Sort first so the draw does not depend on row order from the database.
    candidates.sort((a, b) => a.id.localeCompare(b.id));

    const picked: string[] = [];
    const perCourse = new Map<string, number>();
    const remaining = candidates.slice();
    while (picked.length < DIVE_LENGTH && remaining.length) {
        const eligible = remaining.filter((q) => (perCourse.get(q.courseId) ?? 0) < MAX_PER_COURSE);
        const from = eligible.length ? eligible : remaining;
        // Weighted draw: a well-liked community question is up to 4x as likely.
        const weights = from.map((q) => 1 + Math.min(3, Math.max(0, q.score) / 3));
        let roll = random() * weights.reduce((s, w) => s + w, 0);
        let index = 0;
        while (index < from.length - 1 && (roll -= weights[index]!) > 0) index++;
        const choice = from[index]!;
        picked.push(choice.id);
        perCourse.set(choice.courseId, (perCourse.get(choice.courseId) ?? 0) + 1);
        remaining.splice(remaining.indexOf(choice), 1);
    }

    if (picked.length === 0) return [];
    const [created] = await database
        .insert(dailyDives)
        .values({ day, questionIds: picked })
        .onConflictDoNothing()
        .returning({ questionIds: dailyDives.questionIds });
    if (created) return created.questionIds;
    // Somebody else's request fixed the day first: theirs stands.
    const [row] = await database.select().from(dailyDives).where(eq(dailyDives.day, day)).limit(1);
    return row!.questionIds;
}

async function loadQuestions(ids: string[]): Promise<Map<string, QuestionRow & { courseName: string; courseCode: string }>> {
    if (!ids.length) return new Map();
    const database = await db();
    const rows = await database
        .select({ q: questions, courseName: courses.name, courseCode: courses.code })
        .from(questions)
        .innerJoin(courses, eq(courses.id, questions.courseId))
        .where(inArray(questions.id, ids));
    const learned = await learnedFor(ids);
    return new Map(
        rows.map((r) => [
            r.q.id,
            { ...r.q, answers: mergeLearned(r.q.answers, learned.get(r.q.id) ?? []), courseName: r.courseName, courseCode: r.courseCode },
        ]),
    );
}

/** Counts of each matched answer among the day's divers, per question. */
async function dayCounts(day: string): Promise<Map<string, Map<string, number>>> {
    const rows = await query<{ question_id: string; answer_key: string; n: string | number }>(
        `SELECT question_id, answer_key, count(*) AS n FROM responses
         WHERE day = $1 AND play_id IS NOT NULL AND answer_key IS NOT NULL
         GROUP BY question_id, answer_key`,
        [day],
    );
    const out = new Map<string, Map<string, number>>();
    for (const row of rows) {
        let m = out.get(row.question_id);
        if (!m) out.set(row.question_id, (m = new Map()));
        m.set(row.answer_key, Number(row.n));
    }
    return out;
}

async function questionCounts(questionId: string, day: string | null): Promise<Map<string, number>> {
    const rows = await query<{ answer_key: string; n: string | number }>(
        day
            ? `SELECT answer_key, count(*) AS n FROM responses WHERE question_id = $1 AND day = $2 AND play_id IS NOT NULL AND answer_key IS NOT NULL GROUP BY answer_key`
            : `SELECT answer_key, count(*) AS n FROM responses WHERE question_id = $1 AND answer_key IS NOT NULL GROUP BY answer_key`,
        day ? [questionId, day] : [questionId],
    );
    return new Map(rows.map((r) => [r.answer_key, Number(r.n)]));
}

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

export type PromptView = {
    position: number;
    prompt: string;
    course: string;
    courseCode: string;
    /** Milliseconds left on this prompt's timer. */
    remainingMs: number;
};

export type AnswerResult = {
    position: number;
    typed: string;
    matched: string | null;
    points: number;
    percent: number;
    late: boolean;
    finished: boolean;
};

export type DiveState = {
    day: string;
    length: number;
    available: boolean;
    position: number;
    finished: boolean;
    answered: AnswerResult[];
    prompt: PromptView | null;
};

async function playFor(userId: string, day: string) {
    const database = await db();
    const [play] = await database
        .select()
        .from(divePlays)
        .where(and(eq(divePlays.userId, userId), eq(divePlays.day, day)))
        .limit(1);
    return play ?? null;
}

async function answeredSoFar(playId: string, day: string, ids: string[]): Promise<AnswerResult[]> {
    const database = await db();
    const rows = await database.select().from(responses).where(eq(responses.playId, playId));
    const qs = await loadQuestions(ids);
    const counts = await dayCounts(day);
    return rows
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((row) => {
            const q = qs.get(row.questionId);
            const r = rarity(q?.answers ?? [], counts.get(row.questionId) ?? new Map());
            const matched = q?.answers.find((a) => answerKey(a) === row.answerKey) ?? null;
            return {
                position: row.position ?? 0,
                typed: row.raw,
                matched: matched?.text ?? null,
                points: pointsFor(row.answerKey, r),
                percent: row.answerKey ? percentSaid(row.answerKey, r) : 0,
                late: false,
                finished: false,
            };
        });
}

export async function diveState(userId: string | null): Promise<DiveState> {
    const day = today();
    const ids = await diveQuestionIds(day);
    const base: DiveState = {
        day,
        length: ids.length,
        available: ids.length > 0,
        position: 0,
        finished: false,
        answered: [],
        prompt: null,
    };
    if (!userId || !ids.length) return base;
    const play = await playFor(userId, day);
    if (!play) return base;

    const answered = await answeredSoFar(play.id, day, ids);
    let prompt: PromptView | null = null;
    if (!play.finishedAt && play.servedAt) {
        const q = (await loadQuestions([ids[play.current]!])).get(ids[play.current]!);
        const remainingMs = play.servedAt.getTime() + SECONDS_PER_PROMPT * 1000 - Date.now();
        if (q && remainingMs > -GRACE_SECONDS * 1000) {
            prompt = {
                position: play.current,
                prompt: q.prompt,
                course: q.courseName,
                courseCode: q.courseCode,
                remainingMs: Math.max(0, remainingMs),
            };
        }
    }
    return { ...base, position: play.current, finished: Boolean(play.finishedAt), answered, prompt };
}

/**
 * Show the next prompt and start its clock. Asking again while a prompt is
 * already up returns the same prompt with the clock still running, so a
 * reload buys no time. A prompt whose time has fully run out is recorded as a
 * miss before the next one is shown.
 */
export async function nextPrompt(userId: string): Promise<{ ok: true; prompt: PromptView | null; skipped: AnswerResult | null } | { ok: false; error: string }> {
    const day = today();
    const ids = await diveQuestionIds(day);
    if (!ids.length) return { ok: false, error: "There is no dive today yet." };
    const database = await db();

    let play = await playFor(userId, day);
    if (!play) {
        const [created] = await database.insert(divePlays).values({ id: newId(), day, userId }).onConflictDoNothing().returning();
        play = created ?? (await playFor(userId, day));
    }
    if (!play) return { ok: false, error: "Could not start the dive." };
    if (play.finishedAt) return { ok: true, prompt: null, skipped: null };

    let skipped: AnswerResult | null = null;
    if (play.servedAt) {
        const deadline = play.servedAt.getTime() + (SECONDS_PER_PROMPT + GRACE_SECONDS) * 1000;
        if (Date.now() <= deadline) {
            const q = (await loadQuestions([ids[play.current]!])).get(ids[play.current]!)!;
            return {
                ok: true,
                skipped: null,
                prompt: {
                    position: play.current,
                    prompt: q.prompt,
                    course: q.courseName,
                    courseCode: q.courseCode,
                    remainingMs: Math.max(0, play.servedAt.getTime() + SECONDS_PER_PROMPT * 1000 - Date.now()),
                },
            };
        }
        const result = await recordAnswer(userId, "", true);
        if (!result.ok) return result;
        if (!("result" in result)) return { ok: false, error: "Could not skip the expired prompt." };
        skipped = result.result;
        if (result.result.finished) return { ok: true, prompt: null, skipped };
        play = (await playFor(userId, day))!;
    }

    const servedAt = new Date();
    await database.update(divePlays).set({ servedAt }).where(eq(divePlays.id, play.id));
    const q = (await loadQuestions([ids[play.current]!])).get(ids[play.current]!)!;
    return {
        ok: true,
        skipped,
        prompt: {
            position: play.current,
            prompt: q.prompt,
            course: q.courseName,
            courseCode: q.courseCode,
            remainingMs: SECONDS_PER_PROMPT * 1000,
        },
    };
}

/**
 * Answer the prompt on screen. An answer that isn't on the list doesn't end the
 * prompt: it comes back as `retry` and the clock keeps running. Only a match, an
 * empty answer, `final` (the client's clock ran out) or a late answer is recorded.
 */
export async function recordAnswer(
    userId: string,
    typed: string,
    expired = false,
    final = false,
): Promise<{ ok: true; result: AnswerResult } | { ok: true; retry: true; typed: string } | { ok: false; error: string }> {
    const day = today();
    const ids = await diveQuestionIds(day);
    const play = await playFor(userId, day);
    if (!play || !play.servedAt || play.finishedAt) return { ok: false, error: "No prompt is waiting for an answer." };

    const questionId = ids[play.current]!;
    const q = (await loadQuestions([questionId])).get(questionId);
    if (!q) return { ok: false, error: "That question has gone missing." };

    const late = expired || Date.now() > play.servedAt.getTime() + (SECONDS_PER_PROMPT + GRACE_SECONDS) * 1000;
    const raw = typed.trim().slice(0, 120);
    const match = late ? null : matchAnswer(raw, q.answers, q.prompt) ?? (raw ? await checkAnswer(q, raw, userId) : null);
    if (!match && !late && !final && raw) return { ok: true, retry: true, typed: raw };
    const answers = withAnswer(q.answers, match);
    const key = match ? answerKey(match) : null;
    const position = play.current;
    const finished = position + 1 >= ids.length;

    const database = await db();
    const inserted = await database
        .insert(responses)
        .values({ id: newId(), questionId, playId: play.id, day, position, userId, raw, answerKey: key })
        .onConflictDoNothing()
        .returning({ id: responses.id });
    if (!inserted.length) return { ok: false, error: "That prompt was already answered." };

    await database
        .update(divePlays)
        .set({ current: position + 1, servedAt: null, finishedAt: finished ? new Date() : null })
        .where(eq(divePlays.id, play.id));

    const r = rarity(answers, await questionCounts(questionId, day));
    return {
        ok: true,
        result: {
            position,
            typed: raw,
            matched: match?.text ?? null,
            points: pointsFor(key, r),
            percent: key ? percentSaid(key, r) : 0,
            late,
            finished,
        },
    };
}

// ---------------------------------------------------------------------------
// Results and leaderboard
// ---------------------------------------------------------------------------

export type Reveal = {
    position: number;
    questionId: string;
    prompt: string;
    course: string;
    courseCode: string;
    divers: number;
    yours: { typed: string; matched: string | null; points: number; percent: number } | null;
    /** Every accepted answer, most said first, with today's share. */
    answers: { text: string; percent: number; points: number; count: number }[];
};

export async function diveReveal(day: string, userId: string | null): Promise<Reveal[]> {
    const ids =
        diveCache.get(day) ??
        (await db().then((d) => d.select().from(dailyDives).where(eq(dailyDives.day, day)).limit(1)))[0]?.questionIds ??
        [];
    if (!ids.length) return [];
    const qs = await loadQuestions(ids);
    const counts = await dayCounts(day);
    const database = await db();
    const play = userId ? await playFor(userId, day) : null;
    const mine = play ? await database.select().from(responses).where(eq(responses.playId, play.id)) : [];

    return ids.map((id, position) => {
        const q = qs.get(id)!;
        const r: Rarity = rarity(q.answers, counts.get(id) ?? new Map());
        const own = mine.find((m) => m.position === position);
        return {
            position,
            questionId: id,
            prompt: q.prompt,
            course: q.courseName,
            courseCode: q.courseCode,
            divers: r.total,
            yours: own
                ? {
                      typed: own.raw,
                      matched: q.answers.find((a: Answer) => answerKey(a) === own.answerKey)?.text ?? null,
                      points: pointsFor(own.answerKey, r),
                      percent: own.answerKey ? percentSaid(own.answerKey, r) : 0,
                  }
                : null,
            answers: q.answers
                .map((a) => {
                    const key = answerKey(a);
                    return { text: a.text, count: r.counts.get(key) ?? 0, percent: percentSaid(key, r), points: pointsFor(key, r) };
                })
                .sort((a, b) => b.count - a.count || a.points - b.points || a.text.localeCompare(b.text)),
        };
    });
}

export type LeaderboardRow = { rank: number; userId: string; name: string; score: number; correct: number; finished: boolean };

/**
 * The day's standings. Scores are recomputed from the day's answers each
 * time, so a rare answer stays rare only if it stays rare: everyone's points
 * settle as more people dive, the same way for everyone.
 */
export async function leaderboard(day: string): Promise<LeaderboardRow[]> {
    const rows = await query<{ play_id: string; user_id: string; name: string; finished: boolean; question_id: string; answer_key: string | null }>(
        `SELECT p.id AS play_id, p.user_id, u.display_name AS name, (p.finished_at IS NOT NULL) AS finished,
                r.question_id, r.answer_key
         FROM dive_plays p
         JOIN users u ON u.id = p.user_id
         LEFT JOIN responses r ON r.play_id = p.id
         WHERE p.day = $1`,
        [day],
    );
    const questionIds = [...new Set(rows.map((r) => r.question_id).filter(Boolean))];
    const qs = await loadQuestions(questionIds);
    const counts = await dayCounts(day);
    const rarities = new Map<string, Rarity>();
    for (const id of questionIds) {
        const q = qs.get(id);
        if (q) rarities.set(id, rarity(q.answers, counts.get(id) ?? new Map()));
    }

    const byPlay = new Map<string, LeaderboardRow>();
    for (const row of rows) {
        let entry = byPlay.get(row.play_id);
        if (!entry) {
            entry = { rank: 0, userId: row.user_id, name: row.name, score: 0, correct: 0, finished: Boolean(row.finished) };
            byPlay.set(row.play_id, entry);
        }
        if (row.question_id && row.answer_key) {
            const r = rarities.get(row.question_id);
            if (r) {
                entry.score += pointsFor(row.answer_key, r);
                entry.correct++;
            }
        }
    }
    const sorted = [...byPlay.values()]
        .filter((e) => e.finished)
        .sort((a, b) => b.score - a.score || b.correct - a.correct || a.name.localeCompare(b.name));
    sorted.forEach((e, i) => {
        e.rank = i > 0 && sorted[i - 1]!.score === e.score ? sorted[i - 1]!.rank : i + 1;
    });
    return sorted;
}

// ---------------------------------------------------------------------------
// Practice
// ---------------------------------------------------------------------------

/**
 * A random question from a subject, a course or anywhere (see parseScope),
 * never one in today's dive.
 */
export async function practiceQuestion(scope: string | null, exclude: string[] = []) {
    const todays = new Set(await diveQuestionIds(today()));
    const database = await db();
    const rows = await database
        .select({ id: questions.id, prompt: questions.prompt, courseName: courses.name, courseCode: courses.code })
        .from(questions)
        .innerJoin(courses, eq(courses.id, questions.courseId))
        .where(
            and(
                eq(questions.status, "active"),
                sql`${questions.score} > ${REMOVAL_THRESHOLD}`,
                scopeFilter(scope),
            ),
        );
    const skip = new Set(exclude);
    let pool = rows.filter((r) => !todays.has(r.id) && !skip.has(r.id));
    if (!pool.length) pool = rows.filter((r) => !todays.has(r.id));
    if (!pool.length) return null;
    return pool[Math.floor(Math.random() * pool.length)]!;
}

/** The answers, plus `match` if the AI just found it and it isn't among them yet. */
function withAnswer(answers: Answer[], match: Answer | null): Answer[] {
    return match && !answers.includes(match) && !answers.some((a) => answerKey(a) === answerKey(match)) ? [...answers, match] : answers;
}

export async function practiceAnswer(questionId: string, typed: string, userId: string | null, final = false, who = "anonymous") {
    const todays = new Set(await diveQuestionIds(today()));
    if (todays.has(questionId)) return null;
    const q = (await loadQuestions([questionId])).get(questionId);
    if (!q) return null;
    const raw = typed.trim().slice(0, 120);
    const match = matchAnswer(raw, q.answers, q.prompt) ?? (raw ? await checkAnswer(q, raw, userId ?? who) : null);
    // Not on the list: shake it off and keep going until the clock runs out.
    if (!match && raw && !final) return { retry: true as const, typed: raw };
    const key = match ? answerKey(match) : null;
    const database = await db();
    if (raw) {
        await database.insert(responses).values({ id: newId(), questionId, userId, raw, answerKey: key });
    }
    const answers = withAnswer(q.answers, match);
    const r = rarity(answers, await questionCounts(questionId, null));
    return {
        typed: raw,
        matched: match?.text ?? null,
        points: pointsFor(key, r),
        percent: key ? percentSaid(key, r) : 0,
        answers: answers
            .map((a) => {
                const k = answerKey(a);
                return { text: a.text, percent: percentSaid(k, r), points: pointsFor(k, r), count: r.counts.get(k) ?? 0 };
            })
            .sort((a, b) => b.count - a.count || a.points - b.points || a.text.localeCompare(b.text)),
    };
}
