import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type ExamCategoryDoc = InferSchemaType<typeof schema>;
export const ExamCategory: Model<ExamCategoryDoc> =
  (models.ExamCategory as Model<ExamCategoryDoc>) ?? model<ExamCategoryDoc>("ExamCategory", schema);
