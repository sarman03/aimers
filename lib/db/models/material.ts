import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const MATERIAL_TYPES = ["notes", "practice_paper", "pyq", "important_questions", "revision", "other"] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

/** A file in the private bucket (types: lib/storage/formats.ts). fileKey is never sent to a browser; students read it in the on-site viewer (/api/materials/[id]/view), staff download it (/api/materials/[id]/download). */
const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    type: { type: String, enum: MATERIAL_TYPES, required: true },
    batches: [{ type: Schema.Types.ObjectId, ref: "Batch" }],
    courses: [{ type: Schema.Types.ObjectId, ref: "Course" }], // derived from batches, for filtering
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    chapter: { type: Schema.Types.ObjectId, ref: "Chapter", default: null },
    topic: { type: Schema.Types.ObjectId, ref: "Topic", default: null },
    fileKey: { type: String, required: true },
    fileName: { type: String, required: true },
    fileSize: { type: Number, required: true },
    isFree: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: true },
    uploadedBy: { type: Schema.Types.ObjectId, required: true }, // users._id
    downloads: { type: Number, default: 0 }, // times opened, by students and staff
  },
  { timestamps: true },
);
schema.index({ batches: 1, isPublished: 1, createdAt: -1 });
schema.index({ isFree: 1, isPublished: 1, createdAt: -1 });
schema.index({ uploadedBy: 1, createdAt: -1 });

export type MaterialDoc = InferSchemaType<typeof schema>;
export const Material: Model<MaterialDoc> = (models.Material as Model<MaterialDoc>) ?? model<MaterialDoc>("Material", schema);
