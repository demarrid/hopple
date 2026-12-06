/**
 * Turning what somebody typed into something comparable: case, accents,
 * punctuation and spacing are noise; a leading "the" is noise; the rest is
 * the answer. CJK and other non-Latin letters survive untouched.
 */
export function normalize(input: string): string {
    return input
        .normalize("NFKD")
        .replace(/\p{M}+/gu, "")
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/\+/g, " plus ")
        .replace(/#/g, " sharp ")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        // Only "the": "a"/"an" are too often real ("A* search", "a priori").
        .replace(/^the (?=\S)/, "")
        .replace(/\s+/g, "");
}

/** Damerau-Levenshtein (optimal string alignment) distance, capped for speed. */
export function editDistance(a: string, b: string, cap = 3): number {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > cap) return cap + 1;
    const rows = a.length + 1;
    const cols = b.length + 1;
    const d: number[][] = Array.from({ length: rows }, (_, i) => {
        const row = new Array<number>(cols).fill(0);
        row[0] = i;
        return row;
    });
    for (let j = 0; j < cols; j++) d[0]![j] = j;
    for (let i = 1; i < rows; i++) {
        let best = Infinity;
        for (let j = 1; j < cols; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                v = Math.min(v, d[i - 2]![j - 2]! + 1);
            }
            d[i]![j] = v;
            if (v < best) best = v;
        }
        if (best > cap) return cap + 1;
    }
    return d[rows - 1]![cols - 1]!;
}

/** How many typos to forgive for a target of this (normalised) length. */
export function typoAllowance(length: number): number {
    if (length >= 10) return 2;
    if (length >= 5) return 1;
    return 0;
}

export function slugify(input: string): string {
    return input
        .normalize("NFKD")
        .replace(/\p{M}+/gu, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80);
}

export function newId(): string {
    return crypto.randomUUID();
}
