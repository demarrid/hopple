// Checks for the pure game logic: answer matching and scoring, the wormparty
// engine, and the hopple ranking. No database. Run with `npm run check`.
import assert from "node:assert/strict";

import seed from "@/lib/generated/hopkillion-seed.json";
import { mergeLearned, parseVerdict } from "@/lib/hopkillion/judge";
import { answerKey, matchAnswer, parseAnswerLines, pointsFor, rarity } from "@/lib/hopkillion/rules";
import { isSubjectBank, parseScope, SUBJECTS, subjectOf } from "@/lib/hopkillion/subjects";
import { ENTITY_COUNT, findEntity, guess, hint, mergeGuestGame, secretFor, vocabulary } from "@/lib/hopple/game";
import { mulberry32 } from "@/lib/rng";
import type { Answer } from "@/lib/schema";
import { normalize } from "@/lib/text";
import { isWord } from "@/lib/wormparty/dictionary";
import { apply, newRoom, tick, type RoomState } from "@/lib/wormparty/engine";

let passed = 0;
function test(name: string, run: () => void) {
    try {
        run();
        passed++;
    } catch (error) {
        console.error(`FAIL ${name}`);
        throw error;
    }
}

// --- hopkillion -------------------------------------------------------------

const sorts: Answer[] = [
    { text: "Quicksort", aliases: ["quick sort"], commonness: 5 },
    { text: "Merge sort", aliases: ["mergesort"], commonness: 5 },
    { text: "Heapsort", aliases: [], commonness: 3 },
    { text: "Introsort", aliases: [], commonness: 1 },
    { text: "A* search", aliases: ["A star"], commonness: 3 },
];

test("matching forgives case, spacing and small typos", () => {
    assert.equal(matchAnswer("quick-sort", sorts)?.text, "Quicksort");
    assert.equal(matchAnswer("MERGE SORT", sorts)?.text, "Merge sort");
    assert.equal(matchAnswer("heapsrot", sorts)?.text, "Heapsort");
    assert.equal(matchAnswer("A*", sorts), null);
    assert.equal(matchAnswer("a star", sorts)?.text, "A* search");
    assert.equal(matchAnswer("bubble sort", sorts), null);
    assert.equal(matchAnswer("", sorts), null);
});

test("matching: words the prompt already says can be left off", () => {
    const prompt = "Name a norm or inner product you can put on a vector space";
    const norms: Answer[] = [
        { text: "Dot product", aliases: ["Euclidean inner product"], commonness: 5 },
        { text: "Euclidean norm", aliases: ["2-norm"], commonness: 5 },
        { text: "Weighted inner product", aliases: [], commonness: 1 },
        { text: "Frobenius norm", aliases: [], commonness: 3 },
    ];
    assert.equal(matchAnswer("euclidean", norms, prompt)?.text, "Euclidean norm");
    assert.equal(matchAnswer("Euclidian", norms, prompt)?.text, "Euclidean norm");
    assert.equal(matchAnswer("weighted", norms, prompt)?.text, "Weighted inner product");
    assert.equal(matchAnswer("frobenius", norms, prompt)?.text, "Frobenius norm");
    assert.equal(matchAnswer("euclidean", norms), null);
    assert.equal(matchAnswer("vector", norms, prompt), null);
});

test("rarer answers score more; misses score zero", () => {
    const counts = new Map([[answerKey(sorts[0]!), 10], [answerKey(sorts[1]!), 4]]);
    const r = rarity(sorts, counts);
    const quick = pointsFor(answerKey(sorts[0]!), r);
    const intro = pointsFor(answerKey(sorts[3]!), r);
    assert.equal(quick, 100);
    assert.ok(intro > 900, `introsort scored ${intro}`);
    assert.equal(pointsFor(null, r), 0);
});

test("the prior alone ranks answers by commonness", () => {
    const r = rarity(sorts, new Map());
    assert.ok(pointsFor(answerKey(sorts[3]!), r) > pointsFor(answerKey(sorts[2]!), r));
    assert.ok(pointsFor(answerKey(sorts[2]!), r) > pointsFor(answerKey(sorts[0]!), r));
});

test("contribution parsing", () => {
    const parsed = parseAnswerLines("Quicksort; quick sort\n\nquicksort\nMerge sort");
    assert.equal(parsed.length, 2);
    assert.deepEqual(parsed[0]!.aliases, ["quick sort"]);
});

test("seed bank: \"hashtable\" counts wherever a hash table is a fair answer", () => {
    const qs = (seed as { questions: { prompt: string; answers: Answer[] }[] }).questions;
    const fair = qs.filter((q) => /^Name a (hash table concept|data structure)/.test(q.prompt));
    assert.ok(fair.length >= 3);
    for (const q of fair) {
        for (const typed of ["hashtable", "hash table", "Hash-Table", "hashtabel"]) {
            assert.equal(matchAnswer(typed, q.answers, q.prompt)?.text, "Hash table", `${q.prompt}: ${typed}`);
        }
    }
});

test("subjects: every subject has at least 200 questions and every course's department is a subject or deliberate", () => {
    const data = seed as { courses: { id: string; department: string }[]; questions: { courseId: string }[] };
    for (const s of SUBJECTS) {
        const ids = new Set(data.courses.filter((c) => c.id === s.id || subjectOf(c.department)?.id === s.id).map((c) => c.id));
        const n = data.questions.filter((q) => ids.has(q.courseId)).length;
        assert.ok(n >= 200, `${s.name} has only ${n} questions`);
    }
    const loose = data.courses.filter((c) => !subjectOf(c.department) && !isSubjectBank(c.id)).map((c) => c.id);
    assert.deepEqual(loose, ["first-year-chinese"]);
    assert.deepEqual(parseScope("subject:physics"), { subject: SUBJECTS.find((s) => s.id === "physics") });
    assert.deepEqual(parseScope("data-structures"), { courseId: "data-structures" });
    assert.equal(parseScope("subject:nope"), null);
});

test("seed bank: no question has two answers that normalise the same", () => {
    const problems: string[] = [];
    for (const q of (seed as { questions: { prompt: string; answers: Answer[] }[] }).questions) {
        const seen = new Map<string, string>();
        for (const a of q.answers) {
            const key = normalize(a.text);
            if (seen.has(key)) problems.push(`${q.prompt}: "${a.text}" vs "${seen.get(key)}"`);
            seen.set(key, a.text);
            // Every answer must match itself.
            if (matchAnswer(a.text, q.answers) !== a && normalize(matchAnswer(a.text, q.answers)?.text ?? "") !== key) {
                problems.push(`${q.prompt}: "${a.text}" does not match itself`);
            }
        }
    }
    assert.deepEqual(problems, []);
});

test("seed bank: no prompt appears twice", () => {
    const seen = new Set<string>();
    const repeats: string[] = [];
    for (const q of (seed as { questions: { prompt: string }[] }).questions) {
        const key = normalize(q.prompt);
        if (seen.has(key)) repeats.push(q.prompt);
        seen.add(key);
    }
    assert.deepEqual(repeats, []);
});

test("AI verdicts: listed, new, wrong and garbage", () => {
    assert.deepEqual(parseVerdict('{"verdict":"listed","number":2}', sorts), { accepted: true, text: "Merge sort" });
    assert.deepEqual(parseVerdict('Sure: {"verdict":"new","name":"Timsort"}', sorts), { accepted: true, text: "Timsort" });
    assert.deepEqual(parseVerdict('{"verdict":"new","name":"quick sort"}', sorts), { accepted: true, text: "Quicksort" });
    assert.deepEqual(parseVerdict('{"verdict":"wrong"}', sorts), { accepted: false });
    assert.equal(parseVerdict('{"verdict":"listed","number":99}', sorts), null);
    assert.equal(parseVerdict("no idea", sorts), null);
});

test("AI-accepted answers join the list and then match without asking", () => {
    const merged = mergeLearned(sorts, [
        { raw: "tim sort", answerText: "Timsort" },
        { raw: "qsort", answerText: "Quicksort" },
    ]);
    assert.equal(merged.length, sorts.length + 1);
    assert.equal(sorts[0]!.aliases.includes("qsort"), false, "the original list is untouched");
    assert.equal(matchAnswer("qsort", merged)?.text, "Quicksort");
    const tim = matchAnswer("timsort", merged);
    assert.equal(tim?.text, "Timsort");
    assert.equal(tim?.learned, true);
    assert.equal(tim?.commonness, 1);
});

// --- wormparty --------------------------------------------------------------

test("wormparty: letters change once everyone still in has failed on them", () => {
    const random = mulberry32(7);
    let t = 2_000_000;
    let s: RoomState = newRoom("STMP", "a", t);
    for (const [id, name] of [["a", "Ann"], ["b", "Ben"], ["c", "Cal"]]) s = apply(s, id!, { type: "join", name: name! }, t, random).state;
    s = apply(s, "a", { type: "settings", settings: { startLives: 5 } }, t, random).state;
    s = apply(s, "a", { type: "start" }, t, random).state;
    const first = s.turn!.prompt;
    const prompts: string[] = [];
    for (let i = 0; i < 3; i++) {
        t = s.turn!.fuseEndsAt + 1;
        s = tick(s, t, random).state;
        prompts.push(s.turn!.prompt);
    }
    assert.equal(prompts[0], first, "same letters after one player fails");
    assert.equal(prompts[1], first, "same letters after two of three fail");
    assert.deepEqual(s.turn!.failedBy, [], "all three failed: fresh letters, fresh list");
});

test("dictionary", () => {
    assert.ok(isWord("hopkins") || isWord("worm"));
    assert.ok(isWord("worm"));
    assert.ok(!isWord("qzxv"));
});

test("a two-player game: words pass the worm, fuses take lives, last one wins", () => {
    const random = mulberry32(42);
    let t = 1_000_000;
    let s: RoomState = newRoom("TEST", "a", t);
    s = apply(s, "a", { type: "join", name: "Ada" }, t, random).state;
    s = apply(s, "b", { type: "join", name: "Bo" }, t, random).state;
    assert.equal(s.players.length, 2);
    assert.ok(apply(s, "b", { type: "start" }, t, random).error, "non-host cannot start");
    s = apply(s, "a", { type: "start" }, t, random).state;
    assert.equal(s.status, "playing");

    // A valid word passes the turn and lights a fresh fuse.
    const holder = s.turn!.playerId;
    const other = holder === "a" ? "b" : "a";
    const prompt = s.turn!.prompt;
    const fuseBefore = s.turn!.fuseEndsAt;
    const word = (["worm", "party", "hopkins", "blue", "jay"].find((w) => w.includes(prompt) && isWord(w)) ??
        findWord(prompt))!;
    t += 3000;
    const wrongTurn = apply(s, other, { type: "submit", word }, t, random);
    assert.ok(wrongTurn.error);
    const played = apply(s, holder, { type: "submit", word }, t, random);
    assert.equal(played.error, undefined, `submit ${word} for ${prompt}`);
    s = played.state;
    assert.equal(s.turn!.playerId, other);
    assert.ok(fuseBefore > 0);
    assert.equal(s.turn!.wormBornAt, t);
    assert.ok(s.turn!.fuseEndsAt >= t + s.settings.fuseMin * 1000);
    // The same word can't be used again.
    const again = apply(s, other, { type: "submit", word }, t, random);
    assert.ok(again.error);

    // Let fuses run out until somebody wins.
    for (let i = 0; i < 20 && s.status === "playing"; i++) {
        t = s.turn!.fuseEndsAt + 1;
        s = tick(s, t, random).state;
    }
    assert.equal(s.status, "over");
    assert.ok(s.winnerId === "a" || s.winnerId === "b");
    assert.ok(s.log.some((e) => e.kind === "boom"));
});

test("misses only show example words once nobody has to play those letters", () => {
    const random = mulberry32(11);
    let t = 6_000_000;
    let s = newRoom("TRIO", "a", t);
    for (const [id, name] of [["a", "Ada"], ["b", "Bo"], ["c", "Cy"]] as const) s = apply(s, id, { type: "join", name }, t, random).state;
    s = apply(s, "a", { type: "start" }, t, random).state;
    const prompt = s.turn!.prompt;
    const booms = () => s.log.filter((e) => e.kind === "boom");
    for (let i = 0; i < 2; i++) {
        t = s.turn!.fuseEndsAt + 1;
        s = tick(s, t, random).state;
        const boom = booms().at(-1)!;
        assert.equal(boom.kind === "boom" && boom.examples.length, 0, "letters still in play: no answers");
        assert.equal(s.turn!.prompt, prompt);
    }
    // The third miss stumps everyone, so the letters change and the answers come out.
    t = s.turn!.fuseEndsAt + 1;
    s = tick(s, t, random).state;
    const last = booms().at(-1)!;
    assert.ok(last.kind === "boom" && last.examples.length > 0);
});

test("solo games run until the player is out", () => {
    const random = mulberry32(7);
    let t = 5_000_000;
    let s = newRoom("SOLO", "a", t);
    s = apply(s, "a", { type: "join", name: "Ada" }, t, random).state;
    s = apply(s, "a", { type: "start" }, t, random).state;
    t = s.turn!.fuseEndsAt + 1;
    s = tick(s, t, random).state;
    assert.equal(s.status, "playing");
    t = s.turn!.fuseEndsAt + 1;
    s = tick(s, t, random).state;
    assert.equal(s.status, "over");
});

function findWord(prompt: string): string | undefined {
    for (const w of ["action", "station", "running", "interest", "another", "together", "starter", "remember"]) {
        if (w.includes(prompt) && isWord(w)) return w;
    }
    const letters = "abcdefghijklmnopqrstuvwxyz";
    for (const a of letters) for (const b of letters) {
        for (const w of [prompt + a + b, a + prompt + b, a + b + prompt, prompt + "s", prompt + "ed", prompt + "ing", "un" + prompt]) {
            if (isWord(w)) return w;
        }
    }
    return undefined;
}

// --- hopple -----------------------------------------------------------------

test("hopple: every name finds itself, the secret ranks first, ranks are a permutation", () => {
    assert.ok(ENTITY_COUNT > 50, `only ${ENTITY_COUNT} entities`);
    const day = "2026-12-06";
    const names = vocabulary().map((v) => v.name);
    const ranks = new Set<number>();
    for (const name of names) {
        const g = guess(day, name);
        assert.ok(g, `${name} not found`);
        assert.equal(g!.name, name);
        ranks.add(g!.rank);
    }
    assert.equal(ranks.size, names.length);
    assert.ok(ranks.has(1));
    const h = hint(day, null, []);
    assert.ok(h && h.rank > 1);
    assert.notEqual(secretFor("2026-12-06"), secretFor("2026-12-07"));
    assert.equal(findEntity("zzzz not a place"), null);
});

test("hopple: a signed-out game merges into the account's, without duplicates or moves after the win", () => {
    const day = "2026-12-07";
    const byRank = vocabulary().map((v) => guess(day, v.name)!).sort((a, b) => a.rank - b.rank);
    const [answer, near, mid, far] = [byRank[0]!, byRank[5]!, byRank[40]!, byRank[300]!];
    const empty = { guesses: [], hints: [], solved: false, gaveUp: false };

    // Finished in a signed-out browser, one stray guess already on the account.
    const merged = mergeGuestGame(day, { ...empty, guesses: [far] }, { guesses: [mid.name, near.name, answer.name], hints: [], gaveUp: false })!;
    assert.deepEqual(merged.guesses.map((g) => g.name), [mid.name, near.name, answer.name]);
    assert.equal(merged.solved, true);

    // Unfinished on both: the union, guest moves first, ranks recomputed.
    const both = mergeGuestGame(day, { ...empty, guesses: [far, near] }, { guesses: [near.name, mid.name], hints: [far.name], gaveUp: false })!;
    assert.deepEqual(both.guesses.map((g) => g.name), [near.name, mid.name, far.name]);
    assert.deepEqual(both.hints, []);
    assert.equal(both.guesses[1]!.rank, mid.rank);

    // Nothing new, an account game already over, and unknown names: no change.
    assert.equal(mergeGuestGame(day, { ...empty, guesses: [near] }, { guesses: [near.name], hints: [], gaveUp: false }), null);
    assert.equal(mergeGuestGame(day, { ...empty, guesses: [answer], solved: true }, { guesses: [far.name], hints: [], gaveUp: false }), null);
    assert.equal(mergeGuestGame(day, empty, { guesses: ["not a hopkins place"], hints: [], gaveUp: false }), null);

    // Gave up signed out.
    assert.equal(mergeGuestGame(day, empty, { guesses: [far.name], hints: [], gaveUp: true })!.gaveUp, true);
});

console.log(`${passed} checks passed`);
