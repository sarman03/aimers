import type { Types } from "mongoose";
import { Batch, Faculty, LiveClass } from "@/lib/db/models";
import { formatDateTime, formatTime } from "@/lib/format";

const MIN = 60_000;
/** Classes are at most 60 minutes, so one that started over an hour before this one's start can't overlap it. */
const LONGEST = 60 * MIN;

type Slot = { batches: Types.ObjectId[]; startAt: Date; durationMin: number; teacher?: Types.ObjectId | null; excludeId?: string };

/**
 * The first class that overlaps this slot: one for any of the same batches, or taught by the same teacher. Cancelled
 * and declined classes are free; classes waiting for approval hold their slot. Back-to-back classes are fine.
 * Returns a sentence that names it, or null.
 */
export async function findClash(slot: Slot): Promise<string | null> {
  const end = new Date(slot.startAt.getTime() + slot.durationMin * MIN);
  const who: Record<string, unknown>[] = [{ batches: { $in: slot.batches } }];
  if (slot.teacher) who.push({ teacher: slot.teacher });
  const near = await LiveClass.find(
    {
      ...(slot.excludeId ? { _id: { $ne: slot.excludeId } } : {}),
      status: { $ne: "cancelled" },
      approval: { $ne: "declined" },
      startAt: { $gt: new Date(slot.startAt.getTime() - LONGEST), $lt: end },
      $or: who,
    },
    { title: 1, batches: 1, teacher: 1, startAt: 1, durationMin: 1, approval: 1 },
  ).sort({ startAt: 1 }).lean();
  const other = near.find((c) => c.startAt.getTime() + c.durationMin * MIN > slot.startAt.getTime());
  if (!other) return null;

  const shared = other.batches.find((b) => slot.batches.some((x) => x.equals(b)));
  const when = `${formatDateTime(other.startAt.toISOString())} to ${formatTime(new Date(other.startAt.getTime() + other.durationMin * MIN).toISOString())}`;
  const waiting = other.approval === "pending" ? " (waiting for approval)" : "";
  if (shared) {
    const batch = await Batch.findById(shared, { name: 1 }).lean();
    return `${batch?.name ?? "This batch"} already has "${other.title}"${waiting} on ${when}.`;
  }
  const teacher = other.teacher ? await Faculty.findById(other.teacher, { name: 1 }).lean() : null;
  return `${teacher?.name ?? "This teacher"} is already teaching "${other.title}"${waiting} on ${when}.`;
}
