import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Development/test outbox. Emails land here instead of Gmail when SMTP is not configured. */
const schema = new Schema(
  {
    to: { type: String, required: true, lowercase: true, trim: true, index: true },
    subject: { type: String, required: true },
    text: { type: String, required: true },
    html: { type: String, required: true },
  },
  { timestamps: true },
);
schema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 });

export type DevEmailDoc = InferSchemaType<typeof schema>;
export const DevEmail: Model<DevEmailDoc> = (models.DevEmail as Model<DevEmailDoc>) ?? model<DevEmailDoc>("DevEmail", schema);
