import { Counter } from "@/lib/db/models";

/** AIM-2026-00001: a gap-free (per successful call) sequence per Indian calendar year. */
export async function nextReceiptNo(now: Date = new Date()): Promise<string> {
  const year = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(now);
  const c = await Counter.findOneAndUpdate({ _id: `receipt-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" }).lean();
  return `AIM-${year}-${String(c!.seq).padStart(5, "0")}`;
}
