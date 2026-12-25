import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const PLAN_STATUSES = ["active", "completed", "closed", "refunded"] as const;

/**
 * A course fee paid in parts. The payments themselves are ordinary Payment records with `plan` set; what is still
 * owed is worked out from them (lib/payments/instalments.ts), so nothing here can disagree with the receipts.
 */
const schema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, required: true, index: true },
    unlocks: {
      type: [new Schema({ course: { type: Schema.Types.ObjectId, ref: "Course", required: true }, batch: { type: Schema.Types.ObjectId, ref: "Batch", required: true } }, { _id: false })],
      required: true,
    },
    total: { type: Number, required: true, min: 1 }, // paise, with any extra charged for paying in parts
    // What was still to be paid when the schedule was last saved, in date order. dueOn is the end of that day in India.
    parts: { type: [new Schema({ amount: { type: Number, required: true, min: 1 }, dueOn: { type: Date, required: true } }, { _id: false })], default: [] },
    // completed: fully paid. closed: an admin stopped expecting the rest. refunded: the course was refunded.
    status: { type: String, enum: PLAN_STATUSES, default: "active", index: true },
    // The last reminder sent, as "<due date>:<stage>", so each goes out once.
    lastNotice: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);

export type InstalmentPlanDoc = InferSchemaType<typeof schema>;
export const InstalmentPlan: Model<InstalmentPlanDoc> =
  (models.InstalmentPlan as Model<InstalmentPlanDoc>) ?? model<InstalmentPlanDoc>("InstalmentPlan", schema);
