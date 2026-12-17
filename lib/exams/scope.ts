import type { Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { TeacherAssignment } from "@/lib/db/models";

/** null = every batch (admins). */
export async function batchScope(actor: Actor): Promise<Types.ObjectId[] | null> {
  if (actor.role === "admin") return null;
  return TeacherAssignment.distinct("batch", { teacher: actor.id });
}

export function canManageTest(actor: Actor, test: { createdBy: Types.ObjectId }): boolean {
  return actor.role === "admin" || test.createdBy.toString() === actor.id;
}

export function canViewTest(actor: Actor, test: { createdBy: Types.ObjectId; batches: Types.ObjectId[] }, scope: Types.ObjectId[] | null): boolean {
  if (canManageTest(actor, test)) return true;
  if (scope === null) return true;
  const mine = new Set(scope.map(String));
  return test.batches.some((b) => mine.has(b.toString()));
}
