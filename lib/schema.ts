import {
    boolean,
    index,
    integer,
    jsonb,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Tables. The DDL that creates them is in lib/migrations.ts; keep the two in
 * step (drizzle-kit is deliberately not used, so there is one less tool).
 */

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

// A person who proved a Hopkins address. The address itself is never stored:
// only a keyed hash, which is enough to recognise them next time.
export const users = pgTable("users", {
    id: text("id").primaryKey(),
    emailHash: text("email_hash").notNull().unique(),
    displayName: text("display_name").notNull(),
    isModerator: boolean("is_moderator").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// A code mailed to an address, waiting to be typed back in.
export const loginCodes = pgTable(
    "login_codes",
    {
        id: text("id").primaryKey(),
        emailHash: text("email_hash").notNull(),
        codeHash: text("code_hash").notNull(),
        attempts: integer("attempts").notNull().default(0),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    },
    (t) => [index("login_codes_email_idx").on(t.emailHash)],
);

// Sessions never expire; signing out deletes the row.
export const sessions = pgTable("sessions", {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Hopkillion
// ---------------------------------------------------------------------------

export const courses = pgTable("courses", {
    id: text("id").primaryKey(),
    code: text("code").notNull().default(""),
    name: text("name").notNull(),
    year: text("year").notNull().default(""),
    department: text("department").notNull().default(""),
});

export type Answer = {
    /** Canonical display form. */
    text: string;
    aliases: string[];
    /** 1 (deep cut) to 5 (everyone says it): the prior for rarity before play data exists. */
    commonness: number;
    /** Set on answers the AI accepted that the list didn't have. */
    learned?: boolean;
};

export const questions = pgTable(
    "questions",
    {
        id: text("id").primaryKey(),
        courseId: text("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
        prompt: text("prompt").notNull(),
        answers: jsonb("answers").$type<Answer[]>().notNull(),
        // "seed" questions come from data/hopkillion; "community" from players.
        source: text("source").notNull().default("community"),
        seedKey: text("seed_key").unique(),
        authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
        // "active" | "removed" (by a moderator) | "retired" (a seed prompt no longer in the bank)
        status: text("status").notNull().default("active"),
        score: integer("score").notNull().default(0),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [index("questions_course_idx").on(t.courseId)],
);

export const questionVotes = pgTable(
    "question_votes",
    {
        questionId: text("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
        userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
        value: integer("value").notNull(),
    },
    (t) => [primaryKey({ columns: [t.questionId, t.userId] })],
);

// What the AI said about a typed answer that wasn't on a question's list, so
// each distinct answer is looked up once. Accepted ones join the question's
// answers when it is loaded (see lib/hopkillion/judge.ts); they live here, not
// in `questions.answers`, so a seed re-sync can't wipe them.
export const answerChecks = pgTable(
    "answer_checks",
    {
        questionId: text("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
        typedKey: text("typed_key").notNull(),
        raw: text("raw").notNull(),
        accepted: boolean("accepted").notNull(),
        // The accepted answer's display text: an existing answer's, or a new one.
        answerText: text("answer_text"),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [primaryKey({ columns: [t.questionId, t.typedKey] })],
);

// The seven prompts for a day, fixed the first time anyone asks for them.
export const dailyDives = pgTable("daily_dives", {
    day: text("day").primaryKey(),
    questionIds: jsonb("question_ids").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const divePlays = pgTable(
    "dive_plays",
    {
        id: text("id").primaryKey(),
        day: text("day").notNull(),
        userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
        // Index of the prompt currently on screen, and when it was shown.
        current: integer("current").notNull().default(0),
        servedAt: timestamp("served_at", { withTimezone: true }),
        finishedAt: timestamp("finished_at", { withTimezone: true }),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [uniqueIndex("dive_plays_day_user").on(t.day, t.userId)],
);

// One typed answer. `answerKey` is the normalised canonical text of the answer
// it matched, or null for a miss; rarity is counted over these.
export const responses = pgTable(
    "responses",
    {
        id: text("id").primaryKey(),
        questionId: text("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
        playId: text("play_id").references(() => divePlays.id, { onDelete: "cascade" }),
        day: text("day"),
        position: integer("position"),
        userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
        raw: text("raw").notNull(),
        answerKey: text("answer_key"),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [
        index("responses_question_idx").on(t.questionId),
        index("responses_day_idx").on(t.day),
        uniqueIndex("responses_play_position").on(t.playId, t.position),
    ],
);

// ---------------------------------------------------------------------------
// Hopple
// ---------------------------------------------------------------------------

export const hoppleResults = pgTable(
    "hopple_results",
    {
        day: text("day").notNull(),
        userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
        // Names guessed and hinted, in order; the server keeps these so the
        // leaderboard counts what actually happened.
        guesses: jsonb("guesses").$type<{ name: string; rank: number }[]>().notNull().default([]),
        hints: jsonb("hints").$type<{ name: string; rank: number }[]>().notNull().default([]),
        solvedAt: timestamp("solved_at", { withTimezone: true }),
        gaveUp: boolean("gave_up").notNull().default(false),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [primaryKey({ columns: [t.day, t.userId] })],
);

// ---------------------------------------------------------------------------
// Wormparty
// ---------------------------------------------------------------------------

// A room's whole state is one JSON document, rewritten on every action with
// an optimistic version check. Rooms are small and short-lived, and this keeps
// the game rules in plain TypeScript (lib/wormparty/engine.ts).
export const rooms = pgTable("rooms", {
    code: text("code").primaryKey(),
    state: jsonb("state").notNull(),
    version: integer("version").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const meta = pgTable("meta", {
    key: text("key").primaryKey(),
    value: text("value").notNull(),
});
