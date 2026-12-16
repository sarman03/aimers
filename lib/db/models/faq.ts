import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    question: { type: String, required: true, unique: true, trim: true },
    answer: { type: String, required: true },
    category: { type: String, default: "General" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type FaqDoc = InferSchemaType<typeof schema>;
export const Faq: Model<FaqDoc> = (models.Faq as Model<FaqDoc>) ?? model<FaqDoc>("Faq", schema);
