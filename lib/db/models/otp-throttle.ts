import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  sends: { type: [Date], default: [] },
  expiresAt: { type: Date, required: true },
});
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type OtpThrottleDoc = InferSchemaType<typeof schema>;
export const OtpThrottle: Model<OtpThrottleDoc> =
  (models.OtpThrottle as Model<OtpThrottleDoc>) ?? model<OtpThrottleDoc>("OtpThrottle", schema);
