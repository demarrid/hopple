import type { Answer, Prompt, Rarity } from "../types";

export const a = (name: string, r: Rarity, ...alt: string[]): Answer => ({ a: name, r, alt });

export const p = (id: string, q: string, answers: Answer[], note?: string): Prompt => ({ id, q, answers, note });
