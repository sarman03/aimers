import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Progress of a once-a-day job, e.g. { key: "daily:2026-12-17", done: ["expiryReminders"] }. Removed after 60 days. */
const schema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    done: { type: [String], default: [] },
    lockedUntil: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 60 });

export type JobRunDoc = InferSchemaType<typeof schema>;
export const JobRun: Model<JobRunDoc> = (models.JobRun as Model<JobRunDoc>) ?? model<JobRunDoc>("JobRun", schema);
