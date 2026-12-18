import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const REQUEST_STATUSES = ["new", "activated", "dismissed"] as const;

/** A student pressed "Enrol on WhatsApp" for a course. One per student and course; pressing again reopens and counts it. */
const schema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, required: true },
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    status: { type: String, enum: REQUEST_STATUSES, default: "new" },
    clicks: { type: Number, default: 1 },
    lastClickedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
schema.index({ student: 1, course: 1 }, { unique: true });
schema.index({ status: 1, lastClickedAt: -1 });

export type EnrolmentRequestDoc = InferSchemaType<typeof schema>;
export const EnrolmentRequest: Model<EnrolmentRequestDoc> =
  (models.EnrolmentRequest as Model<EnrolmentRequestDoc>) ?? model<EnrolmentRequestDoc>("EnrolmentRequest", schema);
