import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** One subject's topics in this course. The same subject can have a different syllabus in another course. */
const syllabusSection = new Schema({ subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true }, items: { type: [String], default: [] } }, { _id: false });

/** Schedule pictures uploaded by staff, in page order. isPublic also covers the dates listed by themselves (lib/content/schedule.ts). */
const schedule = new Schema(
  {
    images: { type: [String], default: [] },
    isPublic: { type: Boolean, default: true }, // on the website, not only on students' dashboards
    updatedAt: { type: Date, default: null },
    updatedBy: { type: Schema.Types.ObjectId, default: null }, // users._id
  },
  { _id: false },
);

export const COURSE_KINDS = ["course", "test_series"] as const;

const schema = new Schema(
  {
    // A test series is sold like a course but gives tests only. Records from before series existed have no kind.
    kind: { type: String, enum: COURSE_KINDS, default: "course" },
    // For a test series: students of these courses get it too.
    includedIn: { type: [{ type: Schema.Types.ObjectId, ref: "Course" }], default: [] },
    schedule: { type: schedule, default: undefined },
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
