import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const CLASS_PLATFORMS = ["google_meet", "youtube_live", "zoom", "other"] as const;
export const CLASS_STATUSES = ["scheduled", "rescheduled", "cancelled", "completed"] as const;
/** A teacher's class waits for the admin; the admin's own classes are approved. Older classes have no value: approved. */
export const CLASS_APPROVALS = ["pending", "approved", "declined"] as const;
/** Add to any query for classes students may see, be reminded of or join. */
export const APPROVED_CLASS = { approval: { $nin: ["pending", "declined"] as ("pending" | "declined")[] } };

const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    batches: [{ type: Schema.Types.ObjectId, ref: "Batch", required: true }],
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    chapter: { type: Schema.Types.ObjectId, ref: "Chapter", default: null },
    topic: { type: Schema.Types.ObjectId, ref: "Topic", default: null },
    teacher: { type: Schema.Types.ObjectId, ref: "Faculty", default: null },
    startAt: { type: Date, required: true },
    durationMin: { type: Number, required: true, min: 15, max: 60, default: 60 },
    platform: { type: String, enum: CLASS_PLATFORMS, default: "google_meet" },
    meetingUrl: { type: String, required: true }, // never sent to student pages; only the join route reads it
    status: { type: String, enum: CLASS_STATUSES, default: "scheduled" },
    previousStartAt: [{ type: Date }],
    notes: { type: String, default: "" },
    cancelReason: { type: String, default: "" },
    attendanceTakenAt: { type: Date, default: null }, // when the attendance sheet was last saved
    attendanceTakenBy: { type: Schema.Types.ObjectId, default: null }, // users._id
    reminderSentFor: { type: Date, default: null }, // the startAt the reminder email was queued for; a new time earns a new one
    createdBy: { type: Schema.Types.ObjectId, default: null }, // users._id
    approval: { type: String, enum: CLASS_APPROVALS, default: "approved" },
    series: { type: Schema.Types.ObjectId, default: null }, // shared by classes scheduled together as a repeat (lib/classes/series.ts)
    declineReason: { type: String, default: "" },
  },
  { timestamps: true },
);
schema.index({ batches: 1, startAt: 1 });
schema.index({ startAt: 1 });
schema.index({ series: 1, startAt: 1 }, { partialFilterExpression: { series: { $type: "objectId" } } });

export type LiveClassDoc = InferSchemaType<typeof schema>;
export const LiveClass: Model<LiveClassDoc> = (models.LiveClass as Model<LiveClassDoc>) ?? model<LiveClassDoc>("LiveClass", schema);
