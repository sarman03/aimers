import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, DevEmail, EmailQueue, Enrolment, ExamCategory, InstalmentPlan, Payment } from "@/lib/db/models";
import { toDateInput } from "@/lib/admin/dates";
import { closePlan, countFeesLate, instalmentSchema, listFeesDue, recordInstalment, scheduleSchema, updateSchedule } from "@/lib/admin/payments/instalments";
import { offlinePaymentSchema, recordOfflinePayment } from "@/lib/admin/payments/payments";
import { grantAccess, updateEnrolment } from "@/lib/admin/students/students";
import { todayInIndia } from "@/lib/auth/age";
import { runDailyJobs } from "@/lib/jobs/daily";
import { hasActiveEnrolment } from "@/lib/payments/enrolment";
import { listPlans, planProgress } from "@/lib/payments/instalments";
import { getReceipt } from "@/lib/payments/student";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const DAY = 86_400_000;
const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const yearLeft = async (batch: string) => Math.round(((await Enrolment.findOne({ batch }).lean())!.validUntil.getTime() - Date.now()) / DAY);
const inDays = (n: number) => toDateInput(new Date(Date.now() + n * DAY));
const schedule = (planTotal: number, parts: [number, string][]) => scheduleSchema.parse({ planTotal: String(planTotal), parts: parts.map(([amount, date]) => ({ amount: String(amount), date })) });
const problem = (planTotal: string, parts: Record<string, string>[]) => scheduleSchema.safeParse({ planTotal, parts }).error?.flatten().fieldErrors;

async function world() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const [cet, ppmet, series] = await Course.create([
    { title: "CET", slug: "cet", examCategory: cat._id, price: 1 }, { title: "PPMET", slug: "ppmet", examCategory: cat._id, price: 1 },
    { title: "CET Tests", slug: "cet-tests", examCategory: cat._id, price: 1, kind: "test_series" },
  ]);
  const start = new Date();
  const [a, b, evening, s] = await Batch.create([
    { course: cet._id, name: "Fateh", startDate: start }, { course: ppmet._id, name: "Fateh", startDate: start },
    { course: cet._id, name: "Evening", startDate: start }, { course: series._id, name: "Series", startDate: start },
  ]);
  const input = (over: Record<string, unknown> = {}) =>
    offlinePaymentSchema.parse({ studentEmail: "sia@x.com", studentName: "Sia", batchIds: [a._id.toString(), b._id.toString()], amount: "4000", method: "upi_offline", paidOn: todayInIndia(), ...over });
  return { a: a._id.toString(), b: b._id.toString(), evening: evening._id.toString(), series: s._id.toString(), input };
}

/** ₹4,000 now, then ₹3,000 in 30 days and ₹4,000 in 60. */
async function started() {
  const w = await world();
  const { studentId } = await recordOfflinePayment(w.input(), actor, schedule(11_000, [[3000, inDays(30)], [4000, inDays(60)]]));
  const plan = (await InstalmentPlan.findOne().lean())!;
  const planId = plan._id.toString();
  const pay = (amount: number) => recordInstalment(instalmentSchema.parse({ planId, amount: String(amount), method: "cash", paidOn: todayInIndia() }), actor);
  const view = async (now?: Date) => (await listPlans({ _id: planId }, now))[0];
  /** Moves the first due date into the past, as if time had gone by. */
  const overdueBy = (days: number) => InstalmentPlan.updateOne({ _id: planId }, { $set: { "parts.0.dueOn": new Date(Date.now() - days * DAY) } });
  return { ...w, studentId, planId, pay, view, overdueBy };
}

describe("the schedule", () => {
  it("needs one to four more instalments, with whole amounts and rising dates from today", () => {
    const ok = { amount: "10", date: inDays(5) };
    expect(problem("100", [])).toEqual({ parts: ["Add at least one more instalment"] });
    expect(problem("100", [ok, ok, ok, ok, ok])).toEqual({ parts: ["At most 5 instalments in all"] });
    expect(problem("", [ok])).toEqual({ planTotal: ["Total fee is required"] });
    expect(problem("100", [{ amount: "10", date: "" }])).toEqual({ parts: ["The next instalment: enter a whole amount and a due date"] });
    expect(problem("100", [{ amount: "10.5", date: inDays(5) }])).toEqual({ parts: ["The next instalment: enter a whole amount and a due date"] });
    expect(problem("100", [{ amount: "10", date: inDays(-1) }])).toEqual({ parts: ["The next instalment: the due date can't be in the past"] });
    expect(problem("100", [ok, ok])).toEqual({ parts: ["Remaining instalment 2: the due date must be after the one before it"] });
  });

  it("fills from the earliest instalment, and moves from on track to paused", () => {
    const due = new Date("2027-02-12T18:29:59Z");
    const plan = { total: 1000, parts: [{ amount: 300, dueOn: due }, { amount: 300, dueOn: new Date("2027-03-12T18:29:59Z") }] };
    const at = (days: number, paid = 400) => planProgress(plan, paid, new Date(due.getTime() + days * DAY));
    expect(at(-10)).toMatchObject({ balance: 600, stage: "on_track", next: { left: 300, dueOn: due } });
    expect(at(-3).stage).toBe("soon");
    expect(at(0).stage).toBe("soon");
    expect(at(1).stage).toBe("late");
    expect(at(5).stage).toBe("late");
    expect(at(5.1).stage).toBe("paused");
    expect(at(5.1, 600)).toMatchObject({ stage: "paused", next: { left: 100 } }); // part paid is still late
    expect(at(5.1, 800)).toMatchObject({ stage: "on_track", balance: 200, next: { left: 200 } }); // paid ahead
    expect(at(5.1, 1000)).toMatchObject({ stage: "paid", balance: 0, next: null });
  });
});

describe("starting a plan", () => {
  it("opens every chosen course for its full year, and says what comes next", async () => {
    const w = await started();
    expect(await Enrolment.find().sort({ validUntil: 1 }).lean()).toMatchObject([{ status: "active" }, { status: "active" }]);
    expect(await yearLeft(w.a)).toBe(365);
    expect(await w.view()).toMatchObject({ total: 1_100_000, paid: 400_000, balance: 700_000, stage: "on_track", paidCount: 1, courses: "CET + PPMET", next: { left: 300_000 } });
    const mail = (await DevEmail.findOne({ to: "sia@x.com" }).lean())!;
    expect(mail.text).toContain("Still to pay: ₹7,000");
    expect(mail.text).toContain("Next instalment: ₹3,000, due");
  });

  it("refuses a wrong total, a due date after access ends, a test series and a second plan, saving nothing", async () => {
    const w = await world();
    const none = async () => expect([await Payment.countDocuments(), await InstalmentPlan.countDocuments(), await Enrolment.countDocuments()]).toEqual([0, 0, 0]);
    await expect(recordOfflinePayment(w.input(), actor, schedule(12_000, [[3000, inDays(30)]]))).rejects.toThrow("The payments add up to ₹7,000, but the total fee is ₹12,000");
    await expect(recordOfflinePayment(w.input(), actor, schedule(7000, [[3000, inDays(366)]]))).rejects.toThrow(/before access ends on/);
    await expect(recordOfflinePayment(w.input({ batchIds: [w.a, w.series] }), actor, schedule(7000, [[3000, inDays(30)]]))).rejects.toThrow(/Only courses can be paid in instalments/);
    await none();
    await recordOfflinePayment(w.input(), actor, schedule(7000, [[3000, inDays(30)]]));
    await expect(recordOfflinePayment(w.input(), actor)).rejects.toThrow(/paying for this course in instalments/); // must go through the plan
    expect(await Payment.countDocuments()).toBe(1);
  });
});

describe("paying the rest", () => {
  it("gives each instalment its own receipt, adds no time, and finishes", async () => {
    const w = await started();
    expect(await w.pay(1000)).toEqual({ balance: 600_000, stage: "on_track" });
    expect(await w.view()).toMatchObject({ next: { left: 200_000 }, paidCount: 2 });
    await expect(w.pay(6001)).rejects.toThrow("Only ₹6,000 is left to pay");
    expect(await w.pay(6000)).toEqual({ balance: 0, stage: "paid" });
    expect((await InstalmentPlan.findOne().lean())!.status).toBe("completed");
    await expect(w.pay(1)).rejects.toThrow(/Nothing more is due/);
    expect(await yearLeft(w.a)).toBe(365); // three payments, still one year

    const payments = await Payment.find().sort({ createdAt: 1 }).lean();
    expect(new Set(payments.map((p) => p.receiptNo)).size).toBe(3);
    const receipt = (i: number) => getReceipt(payments[i]._id.toString(), { studentId: w.studentId });
    expect(await receipt(1)).toMatchObject({ course: "CET + PPMET", instalment: { number: 2, paid: 500_000, total: 1_100_000 } });
    expect(await receipt(2)).toMatchObject({ instalment: { number: 3, paid: 1_100_000, total: 1_100_000 } });
    expect(await DevEmail.countDocuments({ subject: /^Payment received/ })).toBe(2);
    await recordOfflinePayment(w.input(), actor); // a finished plan no longer stands in the way
  });

  it("reminds once per stage, pauses after the grace days, and opens again on payment", async () => {
    const w = await started();
    const due = new Date((await w.view()).next!.dueOn).getTime();
    const day = async (n: number) => (await runDailyJobs(new Date(due + n * DAY + 3_600_000))).instalments;
    expect(await day(-10)).toEqual({ paused: 0, notices: 0 });
    expect(await day(-3)).toEqual({ paused: 0, notices: 1 });
    expect(await day(-2)).toEqual({ paused: 0, notices: 0 });
    expect(await day(1)).toEqual({ paused: 0, notices: 1 });
    expect(await hasActiveEnrolment(w.studentId, w.a)).toBe(true);
    expect(await day(5)).toEqual({ paused: 1, notices: 1 });
    expect(await day(6)).toEqual({ paused: 1, notices: 0 });
    expect((await EmailQueue.find({ kind: "fee_reminder" }).sort({ createdAt: 1 }).lean()).map((m) => m.subject.split(" ").slice(0, 3).join(" "))).toEqual(["Instalment due on", "Your instalment is", "Your access is"]);
    expect(await Enrolment.countDocuments({ status: "paused" })).toBe(2);
    expect(await hasActiveEnrolment(w.studentId, w.a)).toBe(false);

    await w.overdueBy(10);
    expect(await countFeesLate()).toBe(1);
    expect(await w.pay(1000)).toMatchObject({ stage: "paused" }); // not enough yet
    expect(await hasActiveEnrolment(w.studentId, w.a)).toBe(false);
    expect(await w.pay(2000)).toMatchObject({ stage: "on_track" });
    expect(await hasActiveEnrolment(w.studentId, w.a)).toBe(true);
    expect(await hasActiveEnrolment(w.studentId, w.b)).toBe(true);
    expect(await EmailQueue.countDocuments({ kind: "fee_reminder", status: "queued" })).toBe(0); // unsent reminders withdrawn
  });
});

describe("what an admin can change", () => {
  it("gives more time, which opens paused access, within five instalments in all", async () => {
    const w = await started();
    await w.overdueBy(10);
    await runDailyJobs(new Date());
    expect(await hasActiveEnrolment(w.studentId, w.a)).toBe(false);
    const e = (await Enrolment.findOne({ batch: w.a }).lean())!;
    await expect(updateEnrolment(e._id.toString(), { op: "reactivate" }, actor)).rejects.toThrow(/An instalment is late/);
    await expect(grantAccess({ studentId: w.studentId, batchIds: [w.a] }, actor)).rejects.toThrow(/in instalments/);

    await expect(updateSchedule(w.planId, schedule(11_000, [[3000, inDays(20)]]), actor)).rejects.toThrow(/add up to ₹7,000/);
    await expect(updateSchedule(w.planId, schedule(11_000, [[7000, inDays(366)]]), actor)).rejects.toThrow(/before access ends on/);
    await updateSchedule(w.planId, schedule(11_500, [[3500, inDays(20)], [4000, inDays(50)]]), actor);
    expect(await w.view()).toMatchObject({ total: 1_150_000, balance: 750_000, stage: "on_track", next: { left: 350_000 } });
    expect(await hasActiveEnrolment(w.studentId, w.a)).toBe(true);

    await w.pay(500);
    await w.pay(500);
    const three = [[1000, inDays(5)], [1000, inDays(6)], [4500, inDays(7)]] as [number, string][];
    await expect(updateSchedule(w.planId, schedule(11_500, three), actor)).rejects.toThrow("3 already paid, so at most 2 more");
    await updateSchedule(w.planId, schedule(11_500, [[2000, inDays(6)], [4500, inDays(7)]]), actor);
    expect(await w.view()).toMatchObject({ paid: 500_000, balance: 650_000, next: { left: 200_000 } });
  });

  it("closing keeps access and stops the reminders", async () => {
    const w = await started();
    await w.overdueBy(10);
    await runDailyJobs(new Date());
    expect((await listFeesDue()).map((r) => [r.student.email, r.stage])).toEqual([["sia@x.com", "paused"]]);
    await closePlan(w.planId, actor);
    expect(await hasActiveEnrolment(w.studentId, w.a)).toBe(true);
    expect(await listFeesDue()).toEqual([]);
    expect((await runDailyJobs(new Date(Date.now() + DAY))).instalments).toEqual({ paused: 0, notices: 0 });
  });

  it("an admin's own suspension is never undone by a payment", async () => {
    const w = await started();
    const e = (await Enrolment.findOne({ batch: w.a }).lean())!;
    await updateEnrolment(e._id.toString(), { op: "suspend" }, actor);
    await w.pay(3000);
    expect((await Enrolment.findById(e._id).lean())!.status).toBe("suspended");
    expect(await hasActiveEnrolment(w.studentId, w.b)).toBe(true);
  });

  it("moving batch takes the plan along, and a refund covers every instalment", async () => {
    const w = await started();
    await w.pay(3000);
    const e = (await Enrolment.findOne({ batch: w.a }).lean())!;
    await updateEnrolment(e._id.toString(), { op: "move", batchId: w.evening }, actor);
    expect((await w.view()).batchIds).toEqual([w.evening, w.b]);
    expect((await Payment.find().lean()).map((p) => p.batch.toString())).toEqual([w.evening, w.evening]);
    await updateEnrolment(e._id.toString(), { op: "refund" }, actor);
    expect(await Payment.countDocuments({ status: "refunded" })).toBe(2);
    expect(await Enrolment.countDocuments({ status: "refunded" })).toBe(2);
    expect(await listFeesDue()).toEqual([]);
    await expect(w.pay(100)).rejects.toThrow(/Nothing more is due/);
  });
});
