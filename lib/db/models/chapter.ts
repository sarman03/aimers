import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    name: { type: String, required: true, trim: true },
    order: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, default: null }, // users._id; older ones are found in the audit log
  },
  { timestamps: true },
);
schema.index({ subject: 1, name: 1 }, { unique: true });

export type ChapterDoc = InferSchemaType<typeof schema>;
export const Chapter: Model<ChapterDoc> = (models.Chapter as Model<ChapterDoc>) ?? model<ChapterDoc>("Chapter", schema);
