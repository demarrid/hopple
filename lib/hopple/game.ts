import entitiesJson from "@/data/hopple/entities.json";
import { dayNumber } from "@/lib/day";
import { seeded, shuffle } from "@/lib/rng";
import { editDistance, normalize, typoAllowance } from "@/lib/text";

/**
 * Hopple: Contexto for Hopkins. One secret entity a day; every guess is
 * answered with its rank among all entities by closeness to the secret.
 *
 * "Closeness" is not a word embedding here -- most of these names are too
 * local for a general model to know. It is a blend of what the entity list
 * records: kind, tags, campus, the links between entries, physical distance
 * between buildings, and the overlap of their descriptions.
 */

export type Entity = {
    name: string;
    aliases?: string[];
    kind: string;
    categories?: string[];
    campus?: string;
    lat?: number;
    lng?: number;
    description?: string;
    related?: string[];
    daily?: boolean;
};

const ENTITIES = (entitiesJson as Entity[]).filter((e) => e && typeof e.name === "string");
const N = ENTITIES.length;

const STOPWORDS = new Set(
    "a an and are as at be by for from has have in into is it its of on or that the their this to was were which with who where students student hopkins johns university jhu campus".split(
        " ",
    ),
);

function tokens(text: string): string[] {
    return text
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^\p{L}\p{N}\s]+/gu, " ")
        .split(/\s+/)
        .filter((t) => t.length > 2 && !STOPWORDS.has(t))
        .map((t) => t.replace(/(ies|es|s)$/, (m) => (m === "ies" ? "y" : "")));
}

// TF-IDF vectors over name, description and tags.
const docs = ENTITIES.map((e) => tokens(`${e.name} ${e.description ?? ""} ${(e.categories ?? []).join(" ")}`));
const df = new Map<string, number>();
for (const doc of docs) for (const t of new Set(doc)) df.set(t, (df.get(t) ?? 0) + 1);
const vectors = docs.map((doc) => {
    const tf = new Map<string, number>();
    for (const t of doc) tf.set(t, (tf.get(t) ?? 0) + 1);
    const v = new Map<string, number>();
    let norm = 0;
    for (const [t, n] of tf) {
        const w = (1 + Math.log(n)) * Math.log((N + 1) / ((df.get(t) ?? 0) + 1));
        v.set(t, w);
        norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
});

function cosine(a: Map<string, number>, b: Map<string, number>): number {
    const [small, large] = a.size < b.size ? [a, b] : [b, a];
    let s = 0;
    for (const [t, w] of small) s += w * (large.get(t) ?? 0);
    return s;
}

const indexByName = new Map(ENTITIES.map((e, i) => [e.name, i]));
const neighbors: Set<number>[] = ENTITIES.map(() => new Set());
ENTITIES.forEach((e, i) => {
    for (const name of e.related ?? []) {
        const j = indexByName.get(name);
        if (j === undefined || j === i) continue;
        neighbors[i]!.add(j);
        neighbors[j]!.add(i);
    }
});
const categorySets = ENTITIES.map((e) => new Set(e.categories ?? []));

function metres(a: Entity, b: Entity): number | null {
    if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
    const rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad;
    const dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export function similarity(i: number, j: number): number {
    if (i === j) return Infinity;
    const a = ENTITIES[i]!;
    const b = ENTITIES[j]!;
    let s = 0;
    if (a.kind === b.kind) s += 0.2;
    if (a.campus && a.campus === b.campus) s += 0.08;

    const ca = categorySets[i]!;
    const cb = categorySets[j]!;
    if (ca.size && cb.size) {
        let shared = 0;
        for (const c of ca) if (cb.has(c)) shared++;
        s += 0.35 * (shared / (ca.size + cb.size - shared));
    }

    if (neighbors[i]!.has(j)) s += 0.4;
    let mutual = 0;
    for (const k of neighbors[i]!) if (neighbors[j]!.has(k)) mutual++;
    s += 0.15 * Math.min(1, mutual / 3);

    const d = metres(a, b);
    if (d !== null) s += 0.25 * Math.exp(-d / 300);

    s += 0.35 * cosine(vectors[i]!, vectors[j]!);
    return s;
}

/** Every entity's 1-based rank for a secret; computed once per secret and kept. */
const rankCache = new Map<number, Int32Array>();
function ranksFor(secret: number): Int32Array {
    const cached = rankCache.get(secret);
    if (cached) return cached;
    const order = ENTITIES.map((_, j) => j).sort(
        (x, y) => similarity(secret, y) - similarity(secret, x) || ENTITIES[x]!.name.localeCompare(ENTITIES[y]!.name),
    );
    const ranks = new Int32Array(N);
    order.forEach((j, position) => (ranks[j] = position + 1));
    if (rankCache.size > 64) rankCache.clear();
    rankCache.set(secret, ranks);
    return ranks;
}

// Lookup by every name and alias, normalised.
const lookup = new Map<string, number>();
ENTITIES.forEach((e, i) => {
    for (const form of [e.name, ...(e.aliases ?? [])]) {
        const key = normalize(form);
        if (key && !lookup.has(key)) lookup.set(key, i);
    }
});

export function findEntity(raw: string): number | null {
    const key = normalize(raw);
    if (!key) return null;
    const exact = lookup.get(key);
    if (exact !== undefined) return exact;
    let best: { i: number; d: number } | null = null;
    const allowance = typoAllowance(key.length);
    if (allowance === 0) return null;
    for (const [form, i] of lookup) {
        const d = editDistance(key, form, allowance);
        if (d <= allowance && (!best || d < best.d)) best = { i, d };
    }
    return best?.i ?? null;
}

const dailyOrder = (() => {
    const candidates = ENTITIES.map((e, i) => (e.daily ? i : -1)).filter((i) => i >= 0);
    const pool = candidates.length >= 10 ? candidates : ENTITIES.map((_, i) => i);
    return shuffle(pool, seeded("hopple-order-v1"));
})();

export function secretFor(day: string): number {
    const n = dayNumber(day);
    return dailyOrder[((n % dailyOrder.length) + dailyOrder.length) % dailyOrder.length]!;
}

export const ENTITY_COUNT = N;

export type GuessResult = { name: string; rank: number; kind: string };

export function guess(day: string, raw: string): GuessResult | null {
    const i = findEntity(raw);
    if (i === null) return null;
    const ranks = ranksFor(secretFor(day));
    return { name: ENTITIES[i]!.name, rank: ranks[i]!, kind: ENTITIES[i]!.kind };
}

/**
 * A hint, Contexto-style: an entity halfway between your best guess and the
 * answer (or the next closer one, if you're already within a couple).
 */
export function hint(day: string, best: number | null, seen: string[]): GuessResult | null {
    const ranks = ranksFor(secretFor(day));
    const taken = new Set(seen.map((s) => findEntity(s)).filter((i): i is number => i !== null));
    const byRank: number[] = [];
    ranks.forEach((r, j) => (byRank[r - 1] = j));
    const ceiling = best && best > 1 ? best : Math.min(N, 300);
    let target = Math.max(2, Math.floor(ceiling / 2));
    if (best && best <= 3) target = 2;
    for (let r = target; r < N; r++) {
        const j = byRank[r - 1]!;
        if (!taken.has(j) && r > 1) return { name: ENTITIES[j]!.name, rank: r, kind: ENTITIES[j]!.kind };
    }
    return null;
}

export function reveal(day: string) {
    const secret = secretFor(day);
    const ranks = ranksFor(secret);
    const closest: GuessResult[] = [];
    ranks.forEach((r, j) => {
        if (r > 1 && r <= 11) closest.push({ name: ENTITIES[j]!.name, rank: r, kind: ENTITIES[j]!.kind });
    });
    closest.sort((a, b) => a.rank - b.rank);
    const e = ENTITIES[secret]!;
    return { name: e.name, kind: e.kind, description: e.description ?? "", campus: e.campus ?? "", closest };
}

export type Played = { guesses: GuessResult[]; hints: GuessResult[]; solved: boolean; gaveUp: boolean };
export type GuestGame = { guesses: string[]; hints: string[]; gaveUp: boolean };

/**
 * Folds a game played signed out (kept only in that browser) into the
 * account's game for the same day, so it follows the player to other
 * devices. Ranks are worked out again here rather than taken from the
 * browser. The guest game's moves come first, since they were made before
 * the player signed in; nothing after the winning guess counts. Returns null
 * when the account's game is already over or nothing would change.
 */
export function mergeGuestGame(day: string, saved: Played, local: GuestGame): Played | null {
    if (saved.solved || saved.gaveUp) return null;
    const resolve = (names: string[]) =>
        names.slice(0, 500).map((n) => guess(day, n)).filter((g): g is GuessResult => g !== null);
    const unique = (list: GuessResult[], skip = new Set<string>()) =>
        list.filter((g) => !skip.has(g.name) && (skip.add(g.name), true));

    let guesses = unique([...resolve(local.guesses), ...saved.guesses]);
    const win = guesses.findIndex((g) => g.rank === 1);
    if (win >= 0) guesses = guesses.slice(0, win + 1);
    const hints = unique([...resolve(local.hints), ...saved.hints], new Set(guesses.map((g) => g.name)));
    const solved = win >= 0;
    const merged = { guesses, hints, solved, gaveUp: !solved && Boolean(local.gaveUp) };

    const same =
        merged.guesses.length === saved.guesses.length &&
        merged.hints.length === saved.hints.length &&
        merged.solved === saved.solved &&
        merged.gaveUp === saved.gaveUp;
    return same ? null : merged;
}

/** Names and aliases for the guess box's suggestions. */
export function vocabulary(): { name: string; aliases: string[]; kind: string }[] {
    return ENTITIES.map((e) => ({ name: e.name, aliases: e.aliases ?? [], kind: e.kind })).sort((a, b) =>
        a.name.localeCompare(b.name),
    );
}
