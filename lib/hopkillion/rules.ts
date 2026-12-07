import type { Answer } from "@/lib/schema";
import { editDistance, normalize, typoAllowance } from "@/lib/text";

export const DIVE_LENGTH = 7;
export const SECONDS_PER_PROMPT = 25;
/** Network slack on top of the visible timer. */
export const GRACE_SECONDS = 3;
/** Net votes a community question needs before it can appear in a daily dive. */
export const COMMUNITY_POOL_THRESHOLD = 3;
/** Net votes at which any question (seed included) leaves the daily pool. */
export const REMOVAL_THRESHOLD = -3;
export const MIN_ANSWERS = 8;

export const answerKey = (answer: Answer) => normalize(answer.text);

/**
 * Which accepted answer, if any, somebody meant.
 *
 * Exact on the normalised form first (text or any alias), then the closest
 * within a typo allowance that grows with length, so "Bolzano-Weirstrass"
 * counts but "ring" never becomes "rank". Last, with the prompt given, the
 * same again against short forms: an answer without the trailing words the
 * prompt already says, so "Euclidean" counts for "Euclidean norm" when the
 * prompt asks for a norm.
 */
export function matchAnswer(raw: string, answers: Answer[], prompt?: string): Answer | null {
    const typed = normalize(raw);
    if (!typed) return null;
    const full = forms(answers, (form) => [normalize(form)]);
    const found = exactOrClosest(typed, full);
    if (found || !prompt) return found;
    const said = promptWords(prompt);
    return exactOrClosest(typed, forms(answers, (form) => shortForm(form, said)));
}

type Form = { answer: Answer; target: string };

/** Every form of every answer, main texts before aliases, so a tie goes to an answer's own name. */
function forms(answers: Answer[], expand: (form: string) => string[]): Form[] {
    const out: Form[] = [];
    for (const answer of answers) for (const t of expand(answer.text)) out.push({ answer, target: t });
    for (const answer of answers) for (const alias of answer.aliases) for (const t of expand(alias)) out.push({ answer, target: t });
    return out;
}

function exactOrClosest(typed: string, candidates: Form[]): Answer | null {
    const exact = candidates.find((c) => c.target === typed);
    if (exact) return exact.answer;
    let best: { answer: Answer; distance: number } | null = null;
    for (const { answer, target } of candidates) {
        const allowance = typoAllowance(Math.min(target.length, typed.length));
        if (allowance === 0) continue;
        const distance = editDistance(typed, target, allowance);
        if (distance <= allowance && (!best || distance < best.distance)) best = { answer, distance };
    }
    return best?.answer ?? null;
}

function words(text: string): string[] {
    return text.split(/[\s-]+/).map(normalize).filter(Boolean);
}

function promptWords(prompt: string): Set<string> {
    const set = new Set<string>();
    for (const w of words(prompt)) {
        set.add(w);
        set.add(w.replace(/(es|s)$/, ""));
    }
    return set;
}

/** Small words that stop the stripping: "theorem of vector calculus" must not shrink to "theorem". */
const STOP = new Set(["a", "an", "the", "of", "for", "on", "in", "to", "and", "or", "with", "by"]);

/** The form minus trailing words the prompt already says, if anything worthwhile is left. */
function shortForm(form: string, said: Set<string>): string[] {
    const ws = words(form);
    let end = ws.length;
    while (end > 1) {
        const w = ws[end - 1]!;
        if (STOP.has(w) || !(said.has(w) || said.has(w.replace(/(es|s)$/, "")))) break;
        end--;
    }
    if (STOP.has(ws[end - 1]!)) return [];
    if (end === ws.length) return [];
    const short = ws.slice(0, end).join("");
    return short.length >= 3 ? [short] : [];
}

const PRIOR_WEIGHT: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 };
/** How many imaginary players the commonness guesses are worth. */
const PRIOR_STRENGTH = 12;

export type Rarity = {
    /** Estimated share of players giving each answer key, prior blended with observed. */
    share: Map<string, number>;
    /** Observed counts per answer key, and the total of valid responses. */
    counts: Map<string, number>;
    total: number;
    maxShare: number;
};

/**
 * How common each answer is: observed counts blended with the commonness
 * guesses, so the first divers of the day are scored sensibly and real play
 * takes over as people play.
 */
export function rarity(answers: Answer[], counts: Map<string, number>): Rarity {
    const weights = answers.map((a) => PRIOR_WEIGHT[a.commonness] ?? 4);
    const weightTotal = weights.reduce((s, w) => s + w, 0) || 1;
    let total = 0;
    for (const answer of answers) total += counts.get(answerKey(answer)) ?? 0;

    const share = new Map<string, number>();
    let maxShare = 0;
    answers.forEach((answer, i) => {
        const key = answerKey(answer);
        const s = ((counts.get(key) ?? 0) + (PRIOR_STRENGTH * weights[i]!) / weightTotal) / (total + PRIOR_STRENGTH);
        share.set(key, s);
        maxShare = Math.max(maxShare, s);
    });
    return { share, counts, total, maxShare };
}

/** 100 for the most common answer, up to 1000 for one nobody else thought of; 0 for a miss. */
export function pointsFor(key: string | null, r: Rarity): number {
    if (!key) return 0;
    const s = r.share.get(key);
    if (s === undefined || r.maxShare === 0) return 0;
    return Math.round(100 + 900 * (1 - s / r.maxShare));
}

export function percentSaid(key: string, r: Rarity): number {
    if (r.total === 0) return 0;
    return Math.round((100 * (r.counts.get(key) ?? 0)) / r.total);
}

/** "Name a..." answers, parsed from the contribution form: one per line, aliases after semicolons. */
export function parseAnswerLines(input: string): Answer[] {
    const seen = new Set<string>();
    const out: Answer[] = [];
    for (const line of input.split(/\r?\n/)) {
        const [text, ...aliases] = line.split(";").map((part) => part.trim()).filter(Boolean);
        if (!text) continue;
        const key = normalize(text);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push({ text: text.slice(0, 80), aliases: aliases.map((a) => a.slice(0, 80)).slice(0, 8), commonness: 3 });
    }
    return out.slice(0, 200);
}
