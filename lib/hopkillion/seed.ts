import { sql } from "drizzle-orm";

import type { DB } from "@/lib/db";
import seed from "@/lib/generated/hopkillion-seed.json";
import { courses, questions, type Answer } from "@/lib/schema";
import { hashString } from "@/lib/rng";
import { slugify } from "@/lib/text";

const BATCH = 250;

type Seed = {
    hash: string;
    courses: { id: string; code: string; name: string; year: string; department: string }[];
    questions: { courseId: string; prompt: string; answers: Answer[] }[];
};

/**
 * Bring the seed question bank (data/hopkillion, gathered by
 * scripts/build-data.mjs) into the database. Runs on startup and does nothing
 * unless the bank changed. Seed questions are matched by course and prompt;
 * their votes, status and play history are kept when their answers change,
 * and one dropped from the bank is retired rather than deleted.
 */
export async function syncSeed(database: DB, query: <T>(sql: string, params?: unknown[]) => Promise<T[]>) {
    const data = seed as Seed;
    const [current] = await query<{ value: string }>("SELECT value FROM meta WHERE key = 'hopkillion_seed'");
    if (current?.value === data.hash) return;

    // A few hundred rows per statement instead of one round trip each, and a
    // row that already matches is left alone rather than rewritten.
    if (data.courses.length) await database
        .insert(courses)
        .values(data.courses)
        .onConflictDoUpdate({
            target: courses.id,
            set: {
                code: sql`excluded.code`,
                name: sql`excluded.name`,
                year: sql`excluded.year`,
                department: sql`excluded.department`,
            },
            setWhere: sql`(${courses.code}, ${courses.name}, ${courses.year}, ${courses.department})
                IS DISTINCT FROM (excluded.code, excluded.name, excluded.year, excluded.department)`,
        });

    // Keyed by seed key, last one winning, as the old row-by-row upsert did: one
    // statement may not touch the same row twice.
    const bySeedKey = new Map<string, typeof questions.$inferInsert>();
    for (const question of data.questions) {
        const seedKey = `${question.courseId}:${slugify(question.prompt)}`;
        bySeedKey.set(seedKey, {
            id: `seed-${hashString(seedKey).toString(36)}-${slugify(question.prompt).slice(0, 24)}`,
            courseId: question.courseId,
            prompt: question.prompt,
            answers: question.answers,
            source: "seed",
            seedKey,
        });
    }
    const rows = [...bySeedKey.values()];
    for (let i = 0; i < rows.length; i += BATCH) {
        await database
            .insert(questions)
            .values(rows.slice(i, i + BATCH))
            .onConflictDoUpdate({
                target: questions.seedKey,
                set: {
                    prompt: sql`excluded.prompt`,
                    answers: sql`excluded.answers`,
                    courseId: sql`excluded.course_id`,
                    // A prompt that comes back to the bank comes back to play.
                    status: sql`CASE WHEN ${questions.status} = 'retired' THEN 'active' ELSE ${questions.status} END`,
                },
                setWhere: sql`(${questions.prompt}, ${questions.answers}, ${questions.courseId})
                    IS DISTINCT FROM (excluded.prompt, excluded.answers, excluded.course_id)
                    OR ${questions.status} = 'retired'`,
            });
    }

    // A seed prompt taken out of the bank leaves play but keeps its row, so its
    // votes and past dives stay intact. Moderator removals are left as they are.
    if (rows.length) {
        await database.execute(
            sql`UPDATE questions SET status = 'retired'
                WHERE source = 'seed' AND status = 'active'
                AND seed_key NOT IN (SELECT jsonb_array_elements_text(${JSON.stringify(rows.map((r) => r.seedKey))}::jsonb))`,
        );
    }

    await database.execute(
        sql`INSERT INTO meta (key, value) VALUES ('hopkillion_seed', ${data.hash})
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    );
}
