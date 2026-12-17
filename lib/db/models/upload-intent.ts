import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Created when a staff member asks for an upload URL. Saving the record that uses the file "claims" it, which proves the
 * key was issued to that user and the upload finished. Unclaimed intents disappear after a day.
 */
const schema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, required: true },
    fileName: { type: String, required: true },
    size: { type: Number, required: true },
    purpose: { type: String, enum: ["material", "lecture"], default: "material" },
    expiresAt: { type: Date, required: true },
    claimedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type UploadIntentDoc = InferSchemaType<typeof schema>;
export const UploadIntent: Model<UploadIntentDoc> = (models.UploadIntent as Model<UploadIntentDoc>) ?? model<UploadIntentDoc>("UploadIntent", schema);
