import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    studentName: { type: String, required: true, trim: true },
    photo: { type: String, default: null },
    exam: { type: String, required: true },
    year: { type: Number, required: true },
    achievement: { type: String, default: "" },
    rank: { type: Number, default: null },
    // An earlier, weaker rank, shown as "1152 → 35".
    previousRank: { type: Number, default: null },
    previousExam: { type: String, default: "" },
    quote: { type: String, default: "" },
    quoteEnglish: { type: String, default: "" },
    /** Cropped picture of the original message. */
    screenshot: { type: String, default: null },
    /** Only admins see this, e.g. which chat the message came from. */
    adminNote: { type: String, default: "" },
    consentRecorded: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export type TestimonialDoc = InferSchemaType<typeof schema>;
export const Testimonial: Model<TestimonialDoc> =
  (models.Testimonial as Model<TestimonialDoc>) ?? model<TestimonialDoc>("Testimonial", schema);
