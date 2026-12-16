import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    guardianEmail: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export type GuardianConsentDoc = InferSchemaType<typeof schema>;
export const GuardianConsent: Model<GuardianConsentDoc> =
  (models.GuardianConsent as Model<GuardianConsentDoc>) ?? model<GuardianConsentDoc>("GuardianConsent", schema);
