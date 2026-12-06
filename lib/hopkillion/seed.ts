import { sql } from "drizzle-orm";

import type { DB } from "@/lib/db";
import seed from "@/lib/generated/hopkillion-seed.json";
import { courses, questions, type Answer } from "@/lib/schema";
import { hashString } from "@/lib/rng";
import { slugify } from "@/lib/text";

type Seed = {
    hash: string;
    courses: { id: string; code: string; name: string; year: string; department: string }[];
    questions: { courseId: string; prompt: string; answers: Answer[] }[];
};

/**
 * Bring the seed question bank (data/hopkillion, gathered by
 * scripts/build-data.mjs) into the database. Runs on startup and does nothing
 * unless the bank changed. Seed questions are matched by course and prompt;
 * their votes, status and play history are kept when their answers change.
 */
export async function syncSeed(database: DB, query: <T>(sql: string, params?: unknown[]) => Promise<T[]>) {
    const data = seed as Seed;
    const [current] = await query<{ value: string }>("SELECT value FROM meta WHERE key = 'hopkillion_seed'");
    if (current?.value === data.hash) return;

    for (const course of data.courses) {
        await database
            .insert(courses)
            .values(course)
            .onConflictDoUpdate({
                target: courses.id,
                set: { code: course.code, name: course.name, year: course.year, department: course.department },
            });
    }

    for (const question of data.questions) {
        const seedKey = `${question.courseId}:${slugify(question.prompt)}`;
        await database
            .insert(questions)
            .values({
                id: `seed-${hashString(seedKey).toString(36)}-${slugify(question.prompt).slice(0, 24)}`,
                courseId: question.courseId,
                prompt: question.prompt,
                answers: question.answers,
                source: "seed",
                seedKey,
            })
            .onConflictDoUpdate({
                target: questions.seedKey,
                set: { prompt: question.prompt, answers: question.answers, courseId: question.courseId },
            });
    }

    await database.execute(
        sql`INSERT INTO meta (key, value) VALUES ('hopkillion_seed', ${data.hash})
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    );
}
