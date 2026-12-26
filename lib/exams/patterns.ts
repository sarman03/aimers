/** Full papers staff can start a test from. A pattern only fills in a new test; everything stays editable on it. */
export type TestPattern = {
  label: string; durationMin: number; skipOption: boolean;
  sections: { name: string; questions: number; marksPerQuestion: number; negativeMarks: number; blankMarks: number }[];
};

const s = (name: string, questions: number, marksPerQuestion = 1, negativeMarks = 0, blankMarks = 0) => ({ name, questions, marksPerQuestion, negativeMarks, blankMarks });

/** PPMET takes marks for a blank question, but the amount isn't known yet: when it is, set it here. */
const PPMET_BLANK_MARKS = 0;

export const PATTERNS = {
  "pau-biology": {
    label: "PAU CET & BSET with Biology", durationMin: 180, skipOption: false,
    sections: [s("Physics", 66, 1, 0.25), s("Chemistry", 66, 1, 0.25), s("Biology", 68, 1, 0.25)],
  },
  "pau-maths": {
    label: "PAU CET & BSET with Mathematics", durationMin: 180, skipOption: false,
    sections: [s("Physics", 66, 1, 0.25), s("Chemistry", 66, 1, 0.25), s("Mathematics", 34, 2, 0.5)],
  },
  ppmet: {
    label: "PPMET", durationMin: 120, skipOption: true,
    sections: ["Physics", "Chemistry", "Biology", "English", "Nursing Aptitude"].map((name) => s(name, 20, 1, 0, PPMET_BLANK_MARKS)),
  },
} satisfies Record<string, TestPattern>;

export type PatternKey = keyof typeof PATTERNS;
export const PATTERN_KEYS = Object.keys(PATTERNS) as PatternKey[];
export const isPattern = (v: unknown): v is PatternKey => typeof v === "string" && Object.hasOwn(PATTERNS, v);

/** The full tests of an exam, by its web address: PAU has two, with Biology or Mathematics. */
export const patternsForExam = (slug: string): PatternKey[] => PATTERN_KEYS.filter((k) => slug.split("-").includes(k.split("-")[0]));

export function patternTotals(key: PatternKey): { questions: number; marks: number } {
  const { sections } = PATTERNS[key];
  return { questions: sections.reduce((n, x) => n + x.questions, 0), marks: sections.reduce((n, x) => n + x.questions * x.marksPerQuestion, 0) };
}

/** "100 questions, 100 marks, 2 hours" */
export function patternSummary(key: PatternKey): string {
  const { questions, marks } = patternTotals(key);
  return `${questions} questions, ${marks} marks, ${PATTERNS[key].durationMin / 60} hours`;
}
