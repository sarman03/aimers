import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Enquiry } from "@/lib/db/models";
import { countNewEnquiries, enquiryUpdateSchema, listEnquiriesAdmin, updateEnquiry } from "@/lib/admin/content/enquiries";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("enquiries inbox", () => {
  it("lists newest first per status with counts and pages", async () => {
    for (let i = 0; i < 27; i++) await Enquiry.create({ name: `Student ${i}`, mobile: "9876543210", purpose: "course", createdAt: new Date(Date.UTC(2027, 0, 1, 0, i)) });
    await Enquiry.create({ name: "Done", mobile: "9876543210", purpose: "general", status: "closed" });
    const first = await listEnquiriesAdmin({ status: "new", page: 1 });
    expect(first).toMatchObject({ total: 27, counts: { new: 27, contacted: 0, closed: 1 }, pageSize: 25 });
    expect(first.rows[0].name).toBe("Student 26");
    expect((await listEnquiriesAdmin({ status: "new", page: 2 })).rows).toHaveLength(2);
    expect(await countNewEnquiries()).toBe(27);
  });

  it("updates status and note with an audit entry", async () => {
    const e = await Enquiry.create({ name: "Simran", mobile: "9876543210", purpose: "admission" });
    await updateEnquiry(e._id.toString(), enquiryUpdateSchema.parse({ status: "contacted", adminNote: "Called, will visit Monday" }), actor);
    expect(await Enquiry.findById(e._id).lean()).toMatchObject({ status: "contacted", adminNote: "Called, will visit Monday" });
    expect(await AuditLog.countDocuments({ action: "enquiry.updated" })).toBe(1);
    expect(enquiryUpdateSchema.safeParse({ status: "spam" }).success).toBe(false);
  });
});
