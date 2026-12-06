import words from "an-array-of-english-words";

/**
 * The word list and the prompts drawn from it.
 *
 * A prompt is a two- or three-letter run that appears inside many words.
 * Each is bucketed by how many words contain it, so the game can start easy
 * ("in", "er") and get meaner as rounds go on ("xp", "gh").
 */

const WORDS = new Set<string>();
for (const w of words as string[]) {
    if (/^[a-z]{2,}$/.test(w)) WORDS.add(w);
}

export function isWord(candidate: string): boolean {
    return WORDS.has(candidate);
}

type Prompt = { text: string; count: number };

let prompts: { easy: Prompt[]; medium: Prompt[]; hard: Prompt[] } | null = null;

function buildPrompts() {
    const counts = new Map<string, number>();
    for (const w of WORDS) {
        const seen = new Set<string>();
        for (let len = 2; len <= 3; len++) {
            for (let i = 0; i + len <= w.length; i++) seen.add(w.slice(i, i + len));
        }
        for (const s of seen) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const easy: Prompt[] = [];
    const medium: Prompt[] = [];
    const hard: Prompt[] = [];
    for (const [text, count] of counts) {
        if (count >= 2500) easy.push({ text, count });
        else if (count >= 700) medium.push({ text, count });
        else if (count >= 250) hard.push({ text, count });
    }
    return { easy, medium, hard };
}

/** A prompt for a game this many successful words in. */
export function pickPrompt(wordsPlayed: number, random: () => number = Math.random): string {
    prompts ??= buildPrompts();
    const roll = random();
    // Harder as the game goes on, but always with some easy breathers.
    const hardShare = Math.min(0.45, wordsPlayed / 80);
    const mediumShare = Math.min(0.5, 0.2 + wordsPlayed / 60);
    const bucket = roll < hardShare ? prompts.hard : roll < hardShare + mediumShare ? prompts.medium : prompts.easy;
    return bucket[Math.floor(random() * bucket.length)]!.text;
}

/** A few words that would have worked, shown after the worm gets somebody. */
export function examplesFor(prompt: string, used: Set<string>, limit = 3): string[] {
    const out: string[] = [];
    for (const w of WORDS) {
        if (w.length >= 4 && w.length <= 10 && w.includes(prompt) && !used.has(w)) {
            out.push(w);
            if (out.length >= 40) break;
        }
    }
    return out.sort(() => Math.random() - 0.5).slice(0, limit);
}
