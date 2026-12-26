import { randomBytes } from "node:crypto";
import { z } from "zod";
import { checkbox, intField, objectId, objectIdList, optionalInt, optionalText, requiredText } from "@/lib/admin/form-data";
import { istDateTime } from "@/lib/admin/dates";
import { DIFFICULTIES } from "@/lib/db/models/question";
import { AREA_TEXT, TEST_AREAS } from "./area";
import { ANSWER_POLICIES, TEST_TYPES } from "@/lib/db/models/test";

export const MAX_SECTIONS = 10;
export const MAX_QUESTIONS = 300;
export const newKey = () => randomBytes(4).toString("hex");

const optionalDateTime = z.preprocess(
  (v) => (typeof v === "string" && v.trim() ? v.trim() : null),
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time").nullable(),
);
/** A number in steps of 0.25. Without a fallback it must be filled in. */
const quarter = (label: string, min: number, fallback?: number) =>
  z.preprocess(
    (v) => (v === "" || v == null ? fallback : Number(v)),
    z.number({ error: `Enter ${label.toLowerCase()}` }).min(min, `${label} must be at least ${min}`).max(100, `${label} must be 100 or less`).multipleOf(0.25, `${label} must be a multiple of 0.25`),
  );

export const testDetailsSchema = z
  .object({
    title: requiredText("Title", 150),
    /** Set when the test is made; saving details never moves a test. */
    area: z.enum(TEST_AREAS).default("course"),
    type: z.enum(TEST_TYPES, { error: "Choose a type" }),
    instructions: optionalText(3000),
    batches: objectIdList,
    isFree: checkbox,
    durationMin: intField("Duration", 5, 300),
    windowStart: optionalDateTime,
    windowEnd: optionalDateTime,
    maxAttempts: intField("Attempts allowed", 1, 20, 1),
    passingPercent: optionalInt("Pass mark", 0, 100),
    shuffleQuestions: checkbox,
    shuffleOptions: checkbox,
    skipOption: checkbox,
    showAnswers: z.enum(ANSWER_POLICIES, { error: "Choose when answers are shown" }),
  })
  .superRefine((v, ctx) => {
    if (!v.isFree && v.batches.length === 0) ctx.addIssue({ code: "custom", path: ["batches"], message: `${AREA_TEXT[v.area].choose}, or make the test free` });
    if (v.windowStart && v.windowEnd) {
      const len = istDateTime(v.windowEnd).getTime() - istDateTime(v.windowStart).getTime();
      if (len <= 0) ctx.addIssue({ code: "custom", path: ["windowEnd"], message: "The window must end after it starts" });
      else if (len < v.durationMin * 60_000) ctx.addIssue({ code: "custom", path: ["windowEnd"], message: "The window must be at least as long as the test" });
    }
  });
export type TestDetailsInput = z.infer<typeof testDetailsSchema>;

export const sectionSchema = z.object({
  name: requiredText("Section name", 60),
  marksPerQuestion: quarter("Marks per question", 0.25),
  negativeMarks: quarter("Negative marks", 0),
  blankMarks: quarter("Marks lost if left blank", 0, 0),
});
type ParsedSection = z.infer<typeof sectionSchema>;
export type SectionInput = Omit<ParsedSection, "blankMarks"> & Partial<Pick<ParsedSection, "blankMarks">>;

export const randomPickSchema = z.object({
  subjectId: objectId,
  chapterId: z.preprocess((v) => (v ? v : null), objectId.nullable()),
  topicId: z.preprocess((v) => (v ? v : null), objectId.nullable()),
  difficulty: z.preprocess((v) => (v ? v : null), z.enum(DIFFICULTIES).nullable()),
  count: intField("Number of questions", 1, 100),
});
export type RandomPickInput = z.infer<typeof randomPickSchema>;
