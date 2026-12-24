import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** One subject's topics in this course. The same subject can have a different syllabus in another course. */
const syllabusSection = new Schema({ subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true }, items: { type: [String], default: [] } }, { _id: false });

const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    examCategory: { type: Schema.Types.ObjectId, ref: "ExamCategory", required: true, index: true },
    description: { type: String, default: "" },
    highlights: { type: [String], default: [] },
    syllabus: { type: [syllabusSection], default: [] },
    subjects: [{ type: Schema.Types.ObjectId, ref: "Subject" }],
    faculty: [{ type: Schema.Types.ObjectId, ref: "Faculty" }],
    thumbnail: { type: String, default: null },
    price: { type: Number, required: true, min: 0 }, // whole rupees
    mrp: { type: Number, default: null, min: 0 }, // whole rupees
    validityDays: { type: Number, default: 365, min: 1 },
    durationText: { type: String, default: "" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
    isFree: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export type CourseDoc = InferSchemaType<typeof schema>;
export const Course: Model<CourseDoc> = (models.Course as Model<CourseDoc>) ?? model<CourseDoc>("Course", schema);
