import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db, query } from "@/lib/db";
import { answerKey, COMMUNITY_POOL_THRESHOLD, MIN_ANSWERS, parseAnswerLines, REMOVAL_THRESHOLD } from "@/lib/hopkillion/rules";
import { scopeFilter } from "@/lib/hopkillion/subjects";
import { courses, questions, questionVotes, users, type Answer } from "@/lib/schema";
import { newId, normalize, slugify } from "@/lib/text";

export type CourseRow = typeof courses.$inferSelect & { questionCount: number };

export async function listCourses(): Promise<CourseRow[]> {
    const rows = await query<{ id: string; code: string; name: string; year: string; department: string; n: string | number }>(
        `SELECT c.id, c.code, c.name, c.year, c.department,
                count(q.id) FILTER (WHERE q.status = 'active') AS n
         FROM courses c LEFT JOIN questions q ON q.course_id = c.id
         GROUP BY c.id ORDER BY c.year, c.name`,
    );
    return rows.map((r) => ({ id: r.id, code: r.code, name: r.name, year: r.year, department: r.department, questionCount: Number(r.n) }));
}

export type QuestionListItem = {
    id: string;
    prompt: string;
    courseId: string;
    courseName: string;
    courseCode: string;
    source: string;
    score: number;
    answerCount: number;
    author: string | null;
    authorId: string | null;
    myVote: number;
    inPool: boolean;
    createdAt: Date;
};

export async function listQuestions(options: {
    viewerId: string | null;
    /** A course id, "subject:<id>", or nothing for every course. */
    scope?: string | null;
    sort?: "top" | "new";
    source?: "community" | "all";
    limit?: number;
}): Promise<QuestionListItem[]> {
    const database = await db();
    const rows = await database
        .select({
            q: questions,
            courseName: courses.name,
            courseCode: courses.code,
            author: users.displayName,
        })
        .from(questions)
        .innerJoin(courses, eq(courses.id, questions.courseId))
        .leftJoin(users, eq(users.id, questions.authorId))
        .where(
            and(
                eq(questions.status, "active"),
                scopeFilter(options.scope),
                options.source === "community" ? eq(questions.source, "community") : undefined,
            ),
        )
        .orderBy(options.sort === "new" ? desc(questions.createdAt) : desc(questions.score), asc(questions.prompt))
        .limit(options.limit ?? 200);

    const votes = options.viewerId
        ? await database.select().from(questionVotes).where(eq(questionVotes.userId, options.viewerId))
        : [];
    const mine = new Map(votes.map((v) => [v.questionId, v.value]));

    return rows.map(({ q, courseName, courseCode, author }) => ({
        id: q.id,
        prompt: q.prompt,
        courseId: q.courseId,
        courseName,
        courseCode,
        source: q.source,
        score: q.score,
        answerCount: q.answers.length,
        author,
        authorId: q.authorId,
        myVote: mine.get(q.id) ?? 0,
        inPool: q.source === "seed" ? q.score > REMOVAL_THRESHOLD : q.score >= COMMUNITY_POOL_THRESHOLD,
        createdAt: q.createdAt,
    }));
}

export async function getQuestion(id: string) {
    const database = await db();
    const [row] = await database
        .select({ q: questions, courseName: courses.name, courseCode: courses.code, author: users.displayName })
        .from(questions)
        .innerJoin(courses, eq(courses.id, questions.courseId))
        .leftJoin(users, eq(users.id, questions.authorId))
        .where(eq(questions.id, id))
        .limit(1);
    return row ?? null;
}

/** Things people typed that matched nothing, most frequent first: candidates for missing answers. */
export async function unmatchedResponses(questionId: string, limit = 15) {
    const rows = await query<{ raw: string; n: string | number }>(
        `SELECT lower(trim(raw)) AS raw, count(*) AS n FROM responses
         WHERE question_id = $1 AND answer_key IS NULL AND trim(raw) <> ''
         GROUP BY lower(trim(raw)) ORDER BY count(*) DESC LIMIT $2`,
        [questionId, limit],
    );
    return rows.map((r) => ({ raw: r.raw, count: Number(r.n) }));
}

export async function ensureCourse(input: { id?: string; code?: string; name?: string }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
    const database = await db();
    if (input.id) {
        const [found] = await database.select({ id: courses.id }).from(courses).where(eq(courses.id, input.id)).limit(1);
        if (found) return { ok: true, id: found.id };
    }
    const name = (input.name ?? "").trim().slice(0, 80);
    const code = (input.code ?? "").trim().toUpperCase().slice(0, 20);
    if (name.length < 3) return { ok: false, error: "Give the course a name." };
    if (code && !/^[A-Z]{2}\.\d{3}\.\d{3}$/.test(code)) return { ok: false, error: "Course codes look like EN.601.220." };
    const id = slugify(name);
    await database.insert(courses).values({ id, code, name }).onConflictDoNothing();
    return { ok: true, id };
}

export async function createQuestion(
    authorId: string,
    input: { courseId: string; prompt: string; answers: string },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
    const prompt = input.prompt.trim().replace(/\s+/g, " ");
    if (prompt.length < 8 || prompt.length > 160) return { ok: false, error: "The prompt should be 8–160 characters." };
    const answers = parseAnswerLines(input.answers);
    if (answers.length < MIN_ANSWERS) {
        return { ok: false, error: `List at least ${MIN_ANSWERS} accepted answers, one per line — rare answers are the point.` };
    }
    const database = await db();
    const [course] = await database.select({ id: courses.id }).from(courses).where(eq(courses.id, input.courseId)).limit(1);
    if (!course) return { ok: false, error: "Pick a course." };

    const [dupe] = await database
        .select({ id: questions.id })
        .from(questions)
        .where(and(eq(questions.courseId, course.id), sql`lower(${questions.prompt}) = ${prompt.toLowerCase()}`))
        .limit(1);
    if (dupe) return { ok: false, error: "That course already has this prompt." };

    const id = newId();
    await database.insert(questions).values({ id, courseId: course.id, prompt, answers, source: "community", authorId, score: 1 });
    // The author's own upvote, so a fresh question starts at +1 like a post would.
    await database.insert(questionVotes).values({ questionId: id, userId: authorId, value: 1 });
    return { ok: true, id };
}

export async function vote(userId: string, questionId: string, value: number): Promise<{ ok: true; score: number } | { ok: false; error: string }> {
    const v = Math.sign(value);
    const database = await db();
    const [q] = await database.select({ id: questions.id }).from(questions).where(eq(questions.id, questionId)).limit(1);
    if (!q) return { ok: false, error: "No such question." };
    if (v === 0) {
        await database.delete(questionVotes).where(and(eq(questionVotes.questionId, questionId), eq(questionVotes.userId, userId)));
    } else {
        await database
            .insert(questionVotes)
            .values({ questionId, userId, value: v })
            .onConflictDoUpdate({ target: [questionVotes.questionId, questionVotes.userId], set: { value: v } });
    }
    const [{ score }] = await query<{ score: number }>(
        `UPDATE questions SET score = COALESCE((SELECT sum(value) FROM question_votes WHERE question_id = $1), 0)
         WHERE id = $1 RETURNING score`,
        [questionId],
    );
    return { ok: true, score: Number(score) };
}

/** Author or moderator: add accepted answers (one per line, aliases after semicolons). */
export async function addAnswers(
    viewer: { id: string; isModerator: boolean },
    questionId: string,
    lines: string,
): Promise<{ ok: true; added: number } | { ok: false; error: string }> {
    const row = await getQuestion(questionId);
    if (!row) return { ok: false, error: "No such question." };
    if (!viewer.isModerator && row.q.authorId !== viewer.id) return { ok: false, error: "Only the author or a moderator can add answers." };
    const existing = new Set(row.q.answers.flatMap((a) => [a.text, ...a.aliases].map(normalize)));
    const fresh = parseAnswerLines(lines).filter((a) => !existing.has(answerKey(a)));
    if (!fresh.length) return { ok: true, added: 0 };
    const answers: Answer[] = [...row.q.answers, ...fresh];
    const database = await db();
    await database.update(questions).set({ answers }).where(eq(questions.id, questionId));
    return { ok: true, added: fresh.length };
}

export async function removeQuestion(viewer: { id: string; isModerator: boolean }, questionId: string) {
    const row = await getQuestion(questionId);
    if (!row) return { ok: false as const, error: "No such question." };
    if (!viewer.isModerator && row.q.authorId !== viewer.id) return { ok: false as const, error: "Only the author or a moderator can remove it." };
    const database = await db();
    await database.update(questions).set({ status: "removed" }).where(eq(questions.id, questionId));
    return { ok: true as const };
}
