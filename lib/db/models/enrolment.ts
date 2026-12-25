import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** paused: an instalment is late (lib/payments/instalments.ts). suspended: an admin's own decision. */
export const ENROLMENT_STATUSES = ["active", "paused", "suspended", "expired", "refunded"] as const;
export const ENROLMENT_SOURCES = ["online", "offline", "admin_grant", "free"] as const;

const schema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, required: true, index: true },
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    batch: { type: Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
    status: { type: String, enum: ENROLMENT_STATUSES, default: "active" },
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    // Access ends with the batch's exam: validUntil is a copy of batch.examDate and moves when an admin changes it.
    followsExam: { type: Boolean, default: false },
    source: { type: String, enum: ENROLMENT_SOURCES, required: true },
    payment: { type: Schema.Types.ObjectId, default: null },
    plan: { type: Schema.Types.ObjectId, ref: "InstalmentPlan", default: null }, // the fee is being paid in parts
    // The validUntil an expiry reminder was last sent for. A renewal moves validUntil, so the next reminder goes out.
    expiryReminderFor: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ plan: 1 }, { partialFilterExpression: { plan: { $type: "objectId" } } });
schema.index({ student: 1, batch: 1 }, { unique: true });

export type EnrolmentDoc = InferSchemaType<typeof schema>;
export const Enrolment: Model<EnrolmentDoc> = (models.Enrolment as Model<EnrolmentDoc>) ?? model<EnrolmentDoc>("Enrolment", schema);
