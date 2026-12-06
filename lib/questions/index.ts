import type { CourseId, Prompt } from "../types";
import { GEN_CHEM } from "./gen-chem";
import { ANALYSIS_1 } from "./analysis-1";
import { ANALYSIS_2 } from "./analysis-2";
import { PROB_STATS } from "./prob-stats";

export const BANKS: Record<CourseId, Prompt[]> = {
  "gen-chem": GEN_CHEM,
  "analysis-1": ANALYSIS_1,
  "analysis-2": ANALYSIS_2,
  "prob-stats": PROB_STATS,
};
