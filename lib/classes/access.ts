import mongoose from "mongoose";
import type { Role } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import { Enrolment, LiveClass, TeacherAssignment } from "@/lib/db/models";
import { isApproved } from "./approval";
import { joinOpensAt, joinWindow } from "./status";

export type JoinDecision =
  | { ok: true; url: string }
  | { ok: false; reason: "not_found" | "forbidden" | "early" | "ended" | "cancelled"; opensAt?: Date };

/** The user's faculty profile id (teachers), read from the users collection. */
export async function facultyIdFor(userId: string): Promise<mongoose.Types.ObjectId | null> {
  const u = await mongoose.connection.db!.collection("users").findOne({ _id: new mongoose.Types.ObjectId(userId) }, { projection: { faculty: 1 } });
  return (u?.faculty as mongoose.Types.ObjectId | undefined) ?? null;
}

/** A teacher's class: taught by their faculty profile, or held for one of their assigned batches. */
export async function teachesClass(userId: string, cls: { teacher?: mongoose.Types.ObjectId | null; batches: mongoose.Types.ObjectId[] }): Promise<boolean> {
  const faculty = await facultyIdFor(userId);
  if (faculty && cls.teacher?.equals(faculty)) return true;
  return Boolean(await TeacherAssignment.exists({ teacher: userId, batch: { $in: cls.batches } }));
}

/**
 * Decides whether this user may open the class's meeting link now.
 * Students: an active, in-date enrolment in one of the class's batches, and the join window is open.
 * Teachers: the class is theirs (their faculty profile, or one of their assigned batches); any time before it ends.
 * Admins: always, unless cancelled.
 */
export async function canJoin(user: { id: string; role: Role }, classId: string, now = new Date()): Promise<JoinDecision> {
  if (!mongoose.isValidObjectId(classId)) return { ok: false, reason: "not_found" };
  await connectDB();
  const cls = await LiveClass.findById(classId).lean();
  if (!cls) return { ok: false, reason: "not_found" };
  // Waiting for approval or declined: not a class yet, except for the admin.
  if (!isApproved(cls) && user.role !== "admin") return { ok: false, reason: "not_found" };

  if (user.role === "student") {
    const enrolled = await Enrolment.exists({ student: user.id, batch: { $in: cls.batches }, status: "active", validUntil: { $gt: now } });
    if (!enrolled) return { ok: false, reason: "forbidden" };
  } else if (user.role === "teacher") {
    if (!(await teachesClass(user.id, cls))) return { ok: false, reason: "forbidden" };
  }

  const w = joinWindow(cls, now);
  if (w === "cancelled" || w === "ended") return { ok: false, reason: w };
  if (w === "early" && user.role === "student") return { ok: false, reason: "early", opensAt: joinOpensAt(cls) };
  return { ok: true, url: cls.meetingUrl };
}
