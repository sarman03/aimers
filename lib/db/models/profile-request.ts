import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const PROFILE_REQUEST_STATUSES = ["pending", "approved", "declined", "withdrawn"] as const;

/**
 * A teacher's change to their own profile (name, photo, phone, details shown on the website). It waits for an admin,
 * who approves or declines it; only one is pending per teacher at a time.
 */
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, required: true, index: true }, // users._id
    faculty: { type: Schema.Types.ObjectId, ref: "Faculty", default: null },
    /** Only the fields that change, with their new values. */
    changes: { type: Schema.Types.Mixed, required: true },
    /** The values they had when asked, to show the admin what changes. */
    before: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: PROFILE_REQUEST_STATUSES, default: "pending", index: true },
    reason: { type: String, default: "" },
    decidedBy: { type: Schema.Types.ObjectId, default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "profile_requests" },
);
schema.index({ user: 1, status: 1 });

export type ProfileRequestDoc = InferSchemaType<typeof schema>;
export const ProfileRequest: Model<ProfileRequestDoc> = (models.ProfileRequest as Model<ProfileRequestDoc>) ?? model<ProfileRequestDoc>("ProfileRequest", schema);
