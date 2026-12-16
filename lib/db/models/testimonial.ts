import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    studentName: { type: String, required: true, trim: true },
    photo: { type: String, default: null },
    exam: { type: String, required: true },
    year: { type: Number, required: true },
    achievement: { type: String, default: "" },
    quote: { type: String, required: true },
    consentRecorded: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export type TestimonialDoc = InferSchemaType<typeof schema>;
export const Testimonial: Model<TestimonialDoc> =
  (models.Testimonial as Model<TestimonialDoc>) ?? model<TestimonialDoc>("Testimonial", schema);
