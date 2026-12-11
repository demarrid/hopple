/**
 * Schema changes, applied in order and recorded in `_migrations`.
 * Append; never edit one that has shipped. Mirror changes in lib/schema.ts.
 */
export const MIGRATIONS: string[] = [
    /* 1: everything */ `
CREATE TABLE users (
    id text PRIMARY KEY,
    email_hash text NOT NULL UNIQUE,
    display_name text NOT NULL,
    is_moderator boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE login_codes (
    id text PRIMARY KEY,
    email_hash text NOT NULL,
    code_hash text NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL
);
CREATE INDEX login_codes_email_idx ON login_codes (email_hash);

CREATE TABLE sessions (
    id text PRIMARY KEY,
    token_hash text NOT NULL UNIQUE,
    user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE courses (
    id text PRIMARY KEY,
    code text NOT NULL DEFAULT '',
    name text NOT NULL,
    year text NOT NULL DEFAULT '',
    department text NOT NULL DEFAULT ''
);

CREATE TABLE questions (
    id text PRIMARY KEY,
    course_id text NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    prompt text NOT NULL,
    answers jsonb NOT NULL,
    source text NOT NULL DEFAULT 'community',
    seed_key text UNIQUE,
    author_id text REFERENCES users(id) ON DELETE SET NULL,
    status text NOT NULL DEFAULT 'active',
    score integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX questions_course_idx ON questions (course_id);

CREATE TABLE question_votes (
    question_id text NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    value integer NOT NULL,
    PRIMARY KEY (question_id, user_id)
);

CREATE TABLE daily_dives (
    day text PRIMARY KEY,
    question_ids jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE dive_plays (
    id text PRIMARY KEY,
    day text NOT NULL,
    user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    current integer NOT NULL DEFAULT 0,
    served_at timestamptz,
    finished_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX dive_plays_day_user ON dive_plays (day, user_id);

CREATE TABLE responses (
    id text PRIMARY KEY,
    question_id text NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    play_id text REFERENCES dive_plays(id) ON DELETE CASCADE,
    day text,
    position integer,
    user_id text REFERENCES users(id) ON DELETE SET NULL,
    raw text NOT NULL,
    answer_key text,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX responses_question_idx ON responses (question_id);
CREATE INDEX responses_day_idx ON responses (day);
CREATE UNIQUE INDEX responses_play_position ON responses (play_id, position);

CREATE TABLE hopple_results (
    day text NOT NULL,
    user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    guesses jsonb NOT NULL DEFAULT '[]',
    hints jsonb NOT NULL DEFAULT '[]',
    solved_at timestamptz,
    gave_up boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (day, user_id)
);

CREATE TABLE rooms (
    code text PRIMARY KEY,
    state jsonb NOT NULL,
    version integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE meta (
    key text PRIMARY KEY,
    value text NOT NULL
);
`,
    /* 2: AI verdicts on answers that weren't on the list */ `
CREATE TABLE answer_checks (
    question_id text NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    typed_key text NOT NULL,
    raw text NOT NULL,
    accepted boolean NOT NULL,
    answer_text text,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (question_id, typed_key)
);
`,
];
