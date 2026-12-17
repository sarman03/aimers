import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

const option = new Schema(
  {
    id: { type: String, required: true }, // stable across edits; tests store answers against it
    text: { type: String, default: "" },
    image: { type: String, default: null },
  },
  { _id: false },
);

/** A multiple-choice question. Content edits bump `version` and keep the previous content in QuestionHistory. */
const schema = new Schema(
  {
    text: { type: String, required: true },
    image: { type: String, default: null },
    options: { type: [option], required: true },
    correctOptionId: { type: String, required: true },
    explanation: { type: String, default: "" },
    examCategory: { type: Schema.Types.ObjectId, ref: "ExamCategory", default: null },
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    chapter: { type: Schema.Types.ObjectId, ref: "Chapter", default: null },
    topic: { type: Schema.Types.ObjectId, ref: "Topic", default: null },
    difficulty: { type: String, enum: DIFFICULTIES, required: true, default: "medium" },
    defaultMarks: { type: Number, default: 1 },
    defaultNegative: { type: Number, default: 0 },
    version: { type: Number, default: 1 },
    createdBy: { type: Schema.Types.ObjectId, required: true }, // users._id
    updatedBy: { type: Schema.Types.ObjectId, default: null },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true },
);
schema.index({ subject: 1, chapter: 1, topic: 1, difficulty: 1, isArchived: 1 });
schema.index({ createdBy: 1, createdAt: -1 });
schema.index({ createdAt: -1 });

export type QuestionDoc = InferSchemaType<typeof schema>;
export const Question: Model<QuestionDoc> = (models.Question as Model<QuestionDoc>) ?? model<QuestionDoc>("Question", schema);
