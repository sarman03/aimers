import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const ATTEMPT_STATUSES = ["in_progress", "submitted", "auto_submitted"] as const;

const answer = new Schema(
  {
    questionKey: { type: String, required: true },
    selectedOptionId: { type: String, default: null },
    markedForReview: { type: Boolean, default: false },
    savedAt: { type: Date, default: null },
  },
  { _id: false },
);

/** One student's sitting of a test. The server owns the clock: `deadline` is fixed when it starts. */
const schema = new Schema(
  {
    test: { type: Schema.Types.ObjectId, ref: "Test", required: true },
    student: { type: Schema.Types.ObjectId, required: true }, // users._id
    attemptNo: { type: Number, required: true },
    startedAt: { type: Date, required: true },
    deadline: { type: Date, required: true },
    status: { type: String, enum: ATTEMPT_STATUSES, default: "in_progress" },
    // Display order for this attempt: question keys (sections in test order) with each question's option order.
    order: [{ _id: false, questionKey: { type: String, required: true }, options: [{ type: String }] }],
    answers: { type: [answer], default: [] },
    submittedAt: { type: Date, default: null },
    result: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);
schema.index({ test: 1, student: 1, attemptNo: 1 }, { unique: true });
schema.index({ status: 1, deadline: 1 });
schema.index({ student: 1, createdAt: -1 });

export type AttemptDoc = InferSchemaType<typeof schema>;
export const Attempt: Model<AttemptDoc> = (models.Attempt as Model<AttemptDoc>) ?? model<AttemptDoc>("Attempt", schema);
