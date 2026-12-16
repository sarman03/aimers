import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const FEEDBACK_STATUSES = ["new", "reviewed"] as const;

const schema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, required: true, index: true },
    course: { type: Schema.Types.ObjectId, ref: "Course", default: null },
    liveClass: { type: Schema.Types.ObjectId, ref: "LiveClass", default: null },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "" },
    status: { type: String, enum: FEEDBACK_STATUSES, default: "new", index: true },
    adminNote: { type: String, default: "" },
  },
  { timestamps: true },
);
schema.index({ createdAt: -1 });

export type FeedbackDoc = InferSchemaType<typeof schema>;
export const Feedback: Model<FeedbackDoc> = (models.Feedback as Model<FeedbackDoc>) ?? model<FeedbackDoc>("Feedback", schema);
