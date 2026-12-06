import type { CourseId } from "./types";

export interface CourseMeta {
  id: CourseId;
  name: string;
  short: string;
  blurb: string;
  /** tailwind-friendly hex accent */
  accent: string;
  glyph: string;
}

export const COURSES: CourseMeta[] = [
  {
    id: "gen-chem",
    name: "General Chemistry",
    short: "Gen Chem",
    blurb: "Periodic table, bonding, gases, solutions, thermo.",
    accent: "#0f766e",
    glyph: "⚗",
  },
  {
    id: "analysis-1",
    name: "Honors Analysis I",
    short: "Analysis I",
    blurb: "Completeness of ℝ, sequences, series, continuity, derivatives.",
    accent: "#4338ca",
    glyph: "ε",
  },
  {
    id: "analysis-2",
    name: "Honors Analysis II",
    short: "Analysis II",
    blurb: "Metric spaces, uniform convergence, several variables, Fourier.",
    accent: "#7e22ce",
    glyph: "∇",
  },
  {
    id: "prob-stats",
    name: "Intermediate Probability & Statistics",
    short: "Prob & Stats",
    blurb: "Distributions, limit theorems, estimation, testing.",
    accent: "#b45309",
    glyph: "σ",
  },
];

export const courseById = (id: CourseId) => COURSES.find((c) => c.id === id)!;
