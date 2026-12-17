import type { Difficulty } from "@/lib/db/models/question";

export const DIFFICULTY_LABELS: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
export const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export const MAX_OPTIONS = OPTION_LETTERS.length;
export const MIN_OPTIONS = 2;
