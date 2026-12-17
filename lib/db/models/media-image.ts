import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Small images (faculty photos, course thumbnails) stored as WebP. Step 6 may move these to R2; pages only see URLs. */
const schema = new Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    bytes: { type: Number, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, default: null },
    // Set for images that must not be guessable (question images): the URL then carries it, /media/<id>-<token>.
    token: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type MediaImageDoc = InferSchemaType<typeof schema>;
export const MediaImage: Model<MediaImageDoc> = (models.MediaImage as Model<MediaImageDoc>) ?? model<MediaImageDoc>("MediaImage", schema);
