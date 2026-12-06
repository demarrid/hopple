export type CourseId = "gen-chem" | "analysis-1" | "analysis-2" | "prob-stats";

export type Rarity = 1 | 2 | 3 | 4 | 5;

/** One accepted answer: display name, rarity (1 = everyone says it, 5 = deep cut), aliases. */
export interface Answer {
  a: string;
  r: Rarity;
  alt: string[];
}

export interface Prompt {
  id: string;
  q: string;
  note?: string;
  answers: Answer[];
}

export type Phase = "lobby" | "question" | "reveal" | "final";

export interface Settings {
  course: CourseId;
  rounds: number;
  seconds: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  color: string;
  score: number;
  connected: boolean;
  isHost: boolean;
  /** has an accepted answer (or used all strikes) this round */
  locked: boolean;
  strikes: number;
}

export interface RoundResult {
  playerId: string;
  name: string;
  color: string;
  answer: string | null;
  rarity: Rarity | null;
  points: number;
  solo: boolean;
  total: number;
}

export interface BoardEntry {
  answer: string;
  rarity: Rarity;
  pickedBy: string[];
}

export interface RevealView {
  results: RoundResult[];
  board: BoardEntry[];
}

export interface BestFind {
  name: string;
  color: string;
  answer: string;
  rarity: Rarity;
  prompt: string;
}

export interface RoomView {
  code: string;
  phase: Phase;
  settings: Settings;
  players: PublicPlayer[];
  round: number;
  totalRounds: number;
  prompt: { q: string; note?: string; count: number } | null;
  deadline: number | null;
  serverNow: number;
  reveal: RevealView | null;
  bestFinds: BestFind[];
  me: {
    id: string;
    isHost: boolean;
    answer: string | null;
    strikes: number;
    misses: string[];
  };
}

export type SubmitResult =
  | { ok: true; status: "accepted"; answer: string }
  | { ok: true; status: "miss"; strikesLeft: number }
  | { ok: false; error: string };

export const MAX_STRIKES = 3;
export const POINTS: Record<Rarity, number> = { 1: 100, 2: 200, 3: 300, 4: 450, 5: 650 };
export const SOLO_BONUS = 100;

export const RARITY_LABEL: Record<Rarity, string> = {
  1: "Obvious",
  2: "Solid",
  3: "Sharp",
  4: "Deep cut",
  5: "Obscure",
};
