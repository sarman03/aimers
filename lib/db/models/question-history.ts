import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** The content a question had at `version`, saved just before an edit replaced it. */
const schema = new Schema(
  {
    question: { type: Schema.Types.ObjectId, ref: "Question", required: true, index: true },
    version: { type: Number, required: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    editedBy: { type: Schema.Types.ObjectId, default: null }, // who made the edit that replaced this version
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
schema.index({ question: 1, version: 1 }, { unique: true });

export type QuestionHistoryDoc = InferSchemaType<typeof schema>;
export const QuestionHistory: Model<QuestionHistoryDoc> =
  (models.QuestionHistory as Model<QuestionHistoryDoc>) ?? model<QuestionHistoryDoc>("QuestionHistory", schema);
