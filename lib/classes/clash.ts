import type { Types } from "mongoose";
import { Batch, Faculty, LiveClass } from "@/lib/db/models";
import { formatDateTime, formatTime } from "@/lib/format";

const MIN = 60_000;
/** Classes are at most 60 minutes, so one that started over an hour before this one's start can't overlap it. */
const LONGEST = 60 * MIN;

type Who = { batches: Types.ObjectId[]; durationMin: number; teacher?: Types.ObjectId | null };
export type Clash = { startAt: Date; text: string };

/**
 * For each start time, the first class that overlaps it: one for any of the same batches, or taught by the same
 * teacher. Cancelled and declined classes are free; classes waiting for approval hold their slot. Back-to-back
 * classes are fine. Each clash has a sentence that names the other class.
 */
export async function findClashes(slot: Who & { starts: Date[]; excludeIds?: (string | Types.ObjectId)[] }): Promise<Clash[]> {
  if (slot.starts.length === 0) return [];
  const times = slot.starts.map((s) => s.getTime());
  const who: Record<string, unknown>[] = [{ batches: { $in: slot.batches } }];
  if (slot.teacher) who.push({ teacher: slot.teacher });
  const near = await LiveClass.find(
    {
      ...(slot.excludeIds?.length ? { _id: { $nin: slot.excludeIds } } : {}),
      status: { $ne: "cancelled" },
      approval: { $ne: "declined" },
      startAt: { $gt: new Date(Math.min(...times) - LONGEST), $lt: new Date(Math.max(...times) + slot.durationMin * MIN) },
      $or: who,
    },
    { title: 1, batches: 1, teacher: 1, startAt: 1, durationMin: 1, approval: 1 },
  ).sort({ startAt: 1 }).lean();
  const found = slot.starts.flatMap((startAt) => {
    const from = startAt.getTime();
    const other = near.find((c) => c.startAt.getTime() < from + slot.durationMin * MIN && c.startAt.getTime() + c.durationMin * MIN > from);
    return other ? [{ startAt, other }] : [];
  });
  if (found.length === 0) return [];

  const [batches, faculty] = await Promise.all([
    Batch.find({ _id: { $in: slot.batches } }, { name: 1 }).lean(),
    slot.teacher ? Faculty.findById(slot.teacher, { name: 1 }).lean() : null,
  ]);
  return found.map(({ startAt, other }) => {
    const shared = other.batches.find((b) => slot.batches.some((x) => x.equals(b)));
    const when = `${formatDateTime(other.startAt.toISOString())} to ${formatTime(new Date(other.startAt.getTime() + other.durationMin * MIN).toISOString())}`;
    const waiting = other.approval === "pending" ? " (waiting for approval)" : "";
    const text = shared
      ? `${batches.find((b) => b._id.equals(shared))?.name ?? "This batch"} already has "${other.title}"${waiting} on ${when}.`
      : `${faculty?.name ?? "This teacher"} is already teaching "${other.title}"${waiting} on ${when}.`;
    return { startAt, text };
  });
}

/** The clash of a single class, as a sentence, or null. */
export async function findClash({ startAt, excludeId, ...slot }: Who & { startAt: Date; excludeId?: string }): Promise<string | null> {
  return (await findClashes({ ...slot, starts: [startAt], excludeIds: excludeId ? [excludeId] : [] }))[0]?.text ?? null;
}
