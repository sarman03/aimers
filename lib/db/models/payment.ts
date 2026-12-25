import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const PAYMENT_METHODS = ["online", "bank_transfer", "upi_offline", "cash", "other", "free"] as const;
export const PAYMENT_STATUSES = ["created", "paid", "failed", "refunded"] as const;
export const PAYMENT_GATEWAYS = ["mock", "razorpay", "none"] as const;

const schema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, required: true, index: true },
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    batch: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
    // Other courses the same payment unlocked (an admin chose several courses when recording it).
    alsoUnlocks: {
      type: [new Schema({ course: { type: Schema.Types.ObjectId, ref: "Course", required: true }, batch: { type: Schema.Types.ObjectId, ref: "Batch", required: true } }, { _id: false })],
      default: [],
    },
    amount: { type: Number, required: true, min: 0 }, // paise
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    status: { type: String, enum: PAYMENT_STATUSES, default: "created", index: true },
    gateway: { type: String, enum: PAYMENT_GATEWAYS, default: "none" },
    gatewayOrderId: { type: String, default: undefined },
    gatewayPaymentId: { type: String, default: undefined },
    reference: { type: String, default: "" },
    note: { type: String, default: "" },
    paidAt: { type: Date, default: null },
    receiptNo: { type: String, default: undefined },
    // One instalment of a fee paid in parts. `instalment` is fixed when it is recorded, so its receipt never changes.
    plan: { type: Schema.Types.ObjectId, ref: "InstalmentPlan", default: null },
    instalment: {
      type: new Schema({ number: { type: Number, required: true }, paid: { type: Number, required: true }, total: { type: Number, required: true } }, { _id: false }), // paise, paid includes this one
      default: null,
    },
    recordedBy: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);
schema.index({ gatewayOrderId: 1 }, { unique: true, sparse: true });
schema.index({ gatewayPaymentId: 1 }, { unique: true, sparse: true });
schema.index({ receiptNo: 1 }, { unique: true, sparse: true });
schema.index({ createdAt: -1 });
schema.index({ plan: 1 }, { partialFilterExpression: { plan: { $type: "objectId" } } });

export type PaymentDoc = InferSchemaType<typeof schema>;
export const Payment: Model<PaymentDoc> = (models.Payment as Model<PaymentDoc>) ?? model<PaymentDoc>("Payment", schema);
