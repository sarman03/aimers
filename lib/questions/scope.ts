import type { Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { connectDB } from "@/lib/db/connect";
import { TeacherAssignment } from "@/lib/db/models";

/** The subjects a teacher teaches in any of their batches. null means "all subjects" (admins). */
export async function subjectScope(actor: Actor): Promise<Types.ObjectId[] | null> {
  if (actor.role === "admin") return null;
  if (actor.role !== "teacher") return [];
  await connectDB();
  return TeacherAssignment.distinct("subjects", { teacher: actor.id });
}

export function inScope(scope: Types.ObjectId[] | null, subjectId: string | Types.ObjectId): boolean {
  return scope === null || scope.some((s) => s.toString() === subjectId.toString());
}
