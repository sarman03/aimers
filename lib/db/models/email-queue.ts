import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const EMAIL_KINDS = ["welcome", "class_change", "test_published", "expiry_reminder", "fee_reminder", "class_reminder", "access_granted", "teacher_welcome", "team_enrolment", "team_enquiry", "team_class", "class_decision", "team_profile", "profile_decision"] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];

/**
 * Bulk email waiting to go out under the daily Gmail cap (lib/email/queue.ts). OTP and payment emails are
 * sent straight away and never pass through here.
 */
const schema = new Schema(
  {
    to: { type: String, required: true, lowercase: true, trim: true },
    subject: { type: String, required: true },
    text: { type: String, required: true },
    html: { type: String, required: true },
    kind: { type: String, enum: EMAIL_KINDS, required: true },
    status: { type: String, enum: ["queued", "sending", "sent", "failed"], default: "queued" },
    attempts: { type: Number, default: 0 },
    sendAfter: { type: Date, default: () => new Date() },
    lockedUntil: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    expiresAt: { type: Date, default: null }, // not sent after this (e.g. a class reminder once the class is over): marked failed instead
    ref: { type: String, default: null }, // what the email is about, e.g. "class:<id>", so it can be withdrawn
  },
  { timestamps: true },
);
schema.index({ status: 1, sendAfter: 1, createdAt: 1 });
schema.index({ sentAt: 1 });
schema.index({ ref: 1 }, { partialFilterExpression: { ref: { $type: "string" } } });
// Sent and failed emails are kept for 30 days for support questions, then removed.
schema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30, partialFilterExpression: { status: { $in: ["sent", "failed"] } } });

export type EmailQueueDoc = InferSchemaType<typeof schema>;
export const EmailQueue: Model<EmailQueueDoc> = (models.EmailQueue as Model<EmailQueueDoc>) ?? model<EmailQueueDoc>("EmailQueue", schema);
