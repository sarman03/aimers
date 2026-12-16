import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Enquiry } from "@/lib/db/models";
import type { EnquiryPurpose } from "@/lib/enquiries/purposes";
import type { Actor } from "../actor";
import { NotFoundError } from "../errors";
import { optionalText } from "../form-data";

export const ENQUIRY_STATUSES = ["new", "contacted", "closed"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];
const PAGE_SIZE = 25;

export const enquiryUpdateSchema = z.object({
  status: z.enum(ENQUIRY_STATUSES, { error: "Choose a status" }),
  adminNote: optionalText(1000),
});

export type EnquiryRow = {
  id: string; name: string; mobile: string; email: string | null; purpose: EnquiryPurpose; message: string;
  source: string; status: EnquiryStatus; adminNote: string; createdAt: string;
};

export async function listEnquiriesAdmin(opts: { status: EnquiryStatus | "all"; page: number }) {
  await connectDB();
  const filter = opts.status === "all" ? {} : { status: opts.status };
  const page = Math.max(1, Math.floor(opts.page) || 1);
  const [rows, total, grouped] = await Promise.all([
    Enquiry.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    Enquiry.countDocuments(filter),
    Enquiry.aggregate<{ _id: EnquiryStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const counts = Object.fromEntries(ENQUIRY_STATUSES.map((s) => [s, grouped.find((g) => g._id === s)?.n ?? 0])) as Record<EnquiryStatus, number>;
  return {
    rows: rows.map((e): EnquiryRow => ({
      id: e._id.toString(),
      name: e.name,
      mobile: e.mobile,
      email: e.email ?? null,
      purpose: e.purpose as EnquiryPurpose,
      message: e.message ?? "",
      source: e.source ?? "contact",
      status: e.status as EnquiryStatus,
      adminNote: e.adminNote ?? "",
      createdAt: (e.createdAt as Date).toISOString(),
    })),
    total,
    counts,
    pageSize: PAGE_SIZE,
  };
}

export async function countNewEnquiries(): Promise<number> {
  await connectDB();
  return Enquiry.countDocuments({ status: "new" });
}

export async function updateEnquiry(id: string, input: z.infer<typeof enquiryUpdateSchema>, actor: Actor): Promise<void> {
  await connectDB();
  const before = await Enquiry.findByIdAndUpdate(id, { $set: input }, { projection: { status: 1 } }).lean();
  if (!before) throw new NotFoundError("This enquiry");
  await writeAudit({
    actorId: actor.id, actorRole: actor.role, action: "enquiry.updated", targetType: "enquiry", targetId: id,
    meta: { status: { from: before.status, to: input.status } },
  });
}
