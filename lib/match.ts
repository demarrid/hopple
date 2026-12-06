import type { Answer } from "./types";

const GREEK: Record<string, string> = {
  "χ": " chi ", "μ": " mu ", "σ": " sigma ", "π": " pi ", "ζ": " zeta ", "λ": " lambda ",
  "ε": " epsilon ", "δ": " delta ", "Σ": " sum ", "∞": " infinity ", "√": " sqrt ",
  "α": " alpha ", "β": " beta ", "γ": " gamma ", "θ": " theta ",
};

/** Words that carry no identity on their own ("Boyle's law" == "Boyle"). */
const FILLER = new Set([
  "a", "an", "the", "of", "for", "on", "s",
  "theorem", "theorems", "thm", "law", "laws", "test", "tests", "rule", "criterion",
  "lemma", "inequality", "distribution", "distributions", "dist", "function", "series",
  "process", "paradox", "problem", "property", "set", "sets", "number", "numbers",
  "convergence", "convergent", "continuity", "continuous", "discontinuity", "method", "equation",
  "estimation", "estimator", "estimators", "estimate", "approach", "technique",
]);

function tokens(raw: string): string[] {
  let s = raw.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  s = s.replace(/[χμσπζλεδΣ∞√αβγθ]/g, (c) => GREEK[c] ?? c);
  s = s.toLowerCase().replace(/['’]s\b/g, "").replace(/&/g, " and ").replace(/\+/g, " plus ").replace(/\*/g, " star ");
  return s.split(/[^a-z0-9]+/).filter(Boolean);
}

export function keys(raw: string): { full: string; core: string } {
  const t = tokens(raw);
  const full = t.join("");
  const core = t.filter((w) => !FILLER.has(w)).join("") || full;
  return { full, core };
}

function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

const tolerance = (len: number) => (len >= 12 ? 2 : len >= 5 ? 1 : 0);

/** Returns the index of the matched answer, or -1. Exact (normalized) matches beat typo matches. */
export function matchAnswer(input: string, answers: Answer[]): number {
  const k = keys(input);
  if (!k.full) return -1;
  const variants = answers.map((ans) => [ans.a, ...ans.alt].map(keys));

  for (let i = 0; i < variants.length; i++) {
    if (variants[i].some((v) => v.full === k.full || v.core === k.core)) return i;
  }

  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < variants.length; i++) {
    for (const v of variants[i]) {
      const tol = Math.min(tolerance(v.core.length), tolerance(k.core.length));
      if (tol === 0 || v.core[0] !== k.core[0]) continue;
      const dist = editDistance(k.core, v.core, tol);
      if (dist <= tol && dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    }
  }
  return best;
}
