import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const ATTENDANCE_MARKS = ["present", "late", "absent"] as const;
export type AttendanceMark = (typeof ATTENDANCE_MARKS)[number];

/**
 * One student at one live class. Clicking Join creates the row (firstJoinAt, joins); the teacher's or admin's saved
 * attendance sheet sets `mark`, and adds rows for students who never joined. Free Meet can't tell us who stayed, so
 * the join click is only a suggestion until the sheet is saved.
 */
const schema = new Schema(
  {
    liveClass: { type: Schema.Types.ObjectId, ref: "LiveClass", required: true },
    student: { type: Schema.Types.ObjectId, required: true }, // users._id
    firstJoinAt: { type: Date, default: null },
    joins: { type: Number, default: 0 },
    mark: { type: String, enum: ATTENDANCE_MARKS, default: null },
    markedBy: { type: Schema.Types.ObjectId, default: null },
    markedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ liveClass: 1, student: 1 }, { unique: true });
schema.index({ student: 1, mark: 1 });

export type AttendanceDoc = InferSchemaType<typeof schema>;
export const Attendance: Model<AttendanceDoc> = (models.Attendance as Model<AttendanceDoc>) ?? model<AttendanceDoc>("Attendance", schema);
