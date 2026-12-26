import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const PLAN_KINDS = ["classes", "pyq", "test", "revision"] as const;

/** One line of the study plan: the days a chapter is taught, or a planned test before it is made. Days only, no times. */
const schema = new Schema(
  {
    kind: { type: String, enum: PLAN_KINDS, required: true },
    // The chapter or chapters a line belongs to. Lines with the same unit are shown together: classes, PYQs, test.
    unit: { type: String, default: "", trim: true },
    title: { type: String, required: true, trim: true },
    syllabus: { type: String, default: "" },
    subject: { type: Schema.Types.ObjectId, ref: "Subject", default: null }, // null: a full test over several subjects
    fromDay: { type: String, required: true }, // "YYYY-MM-DD" in India
    toDay: { type: String, required: true },
    // Test series for a test, or course batches. Never both, because a test can't be for both.
    batches: [{ type: Schema.Types.ObjectId, ref: "Batch" }],
    test: { type: Schema.Types.ObjectId, ref: "Test", default: null }, // the real test, once made
    createdBy: { type: Schema.Types.ObjectId, required: true }, // users._id
    updatedBy: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);
schema.index({ batches: 1, fromDay: 1 });
schema.index({ test: 1 });

export type PlanItemDoc = InferSchemaType<typeof schema>;
export const PlanItem: Model<PlanItemDoc> = (models.PlanItem as Model<PlanItemDoc>) ?? model<PlanItemDoc>("PlanItem", schema);
