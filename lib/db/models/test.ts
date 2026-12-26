import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { TEST_AREAS } from "@/lib/exams/area";
import { DIFFICULTIES } from "./question";

export const TEST_TYPES = ["live", "practice", "chapter", "topic", "subject", "mock", "pyq", "special"] as const;
export const TEST_STATUSES = ["draft", "published", "closed"] as const;
export const ANSWER_POLICIES = ["immediate", "after_window", "manual"] as const;

/** The question as it was when the test was published. Later bank edits never reach it. */
const snapshot = new Schema(
  {
    text: { type: String, required: true },
    image: { type: String, default: null },
    options: [{ _id: false, id: { type: String, required: true }, text: { type: String, default: "" }, image: { type: String, default: null } }],
    correctOptionId: { type: String, required: true },
    explanation: { type: String, default: "" },
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    chapter: { type: Schema.Types.ObjectId, ref: "Chapter", default: null },
    topic: { type: Schema.Types.ObjectId, ref: "Topic", default: null },
    difficulty: { type: String, enum: DIFFICULTIES, default: "medium" },
  },
  { _id: false },
);

const item = new Schema(
  {
    key: { type: String, required: true }, // stable id of this question within the test; answers refer to it
    questionId: { type: Schema.Types.ObjectId, ref: "Question", required: true },
    version: { type: Number, default: null }, // set on publish
    snapshot: { type: snapshot, default: null }, // set on publish
  },
  { _id: false },
);

const section = new Schema(
  {
    key: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    marksPerQuestion: { type: Number, required: true, default: 4 },
    negativeMarks: { type: Number, required: true, default: 1 },
    blankMarks: { type: Number, default: 0 }, // lost for a question left blank; never for the skip option
    targetQuestions: { type: Number, default: null }, // how many the paper should have, when made from a pattern
    questions: { type: [item], default: [] },
  },
  { _id: false },
);

const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    type: { type: String, enum: TEST_TYPES, required: true, default: "practice" },
    // Test series or a course's own tests (lib/exams/area.ts). Its batches are all of that side.
    area: { type: String, enum: TEST_AREAS, default: "course" },
    instructions: { type: String, default: "" },
    batches: [{ type: Schema.Types.ObjectId, ref: "Batch" }],
    isFree: { type: Boolean, default: false },
    durationMin: { type: Number, required: true },
    windowStart: { type: Date, default: null },
    windowEnd: { type: Date, default: null },
    maxAttempts: { type: Number, default: 1 },
    passingPercent: { type: Number, default: null },
    shuffleQuestions: { type: Boolean, default: true },
    shuffleOptions: { type: Boolean, default: false },
    skipOption: { type: Boolean, default: false }, // adds option E, "I don't know / skip" (lib/exams/skip.ts)
    resultPolicy: {
      showAnswers: { type: String, enum: ANSWER_POLICIES, default: "immediate" },
      answersReleasedAt: { type: Date, default: null },
    },
    sections: { type: [section], default: [] },
    status: { type: String, enum: TEST_STATUSES, default: "draft" },
    createdBy: { type: Schema.Types.ObjectId, required: true }, // users._id
    publishedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ status: 1, batches: 1, windowStart: 1 });
schema.index({ createdBy: 1, createdAt: -1 });
schema.index({ "sections.questions.questionId": 1 });

export type TestDoc = InferSchemaType<typeof schema>;
export const Test: Model<TestDoc> = (models.Test as Model<TestDoc>) ?? model<TestDoc>("Test", schema);
