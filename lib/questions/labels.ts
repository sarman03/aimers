import type { Difficulty } from "@/lib/db/models/question";

export const DIFFICULTY_LABELS: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
export const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export const MAX_OPTIONS = OPTION_LETTERS.length;
export const MIN_OPTIONS = 2;

/** The most questions the New question page saves in one go. */
export const MAX_QUESTIONS_AT_ONCE = 50;
