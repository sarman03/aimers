import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { istDateTime, toDateInput, toDateTimeInput } from "@/lib/admin/dates";
import { ClashError, FieldError } from "@/lib/admin/errors";
import { classSchema, classUpdateSchema, createClass, getClassAdmin, rescheduleSchema } from "@/lib/admin/classes/classes";
import { addDays, weekStart } from "@/lib/calendar/range";
import { approveClass, declineClass, requestClasses, teacherCancel, teacherReschedule } from "@/lib/classes/requests";
import { cancelSeries, createSeries, parseRepeat, rescheduleSeries, seriesInfo, updateSeries } from "@/lib/classes/series";
import { Announcement, EmailQueue, Faculty, LiveClass } from "@/lib/db/models";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const monday = addDays(weekStart(toDateInput(new Date())), 14);
const at = (day: number, time = "17:00") => `${addDays(monday, day)}T${time}`;
const starts = async () => (await LiveClass.find({ status: { $ne: "cancelled" } }).sort({ startAt: 1 }).lean()).map((c) => toDateTimeInput(c.startAt));

async function world() {
  const w = await examWorld();
  const faculty = await Faculty.create({ name: "Tara Kaur", slug: "tara" });
  await mongoose.connection.db!.collection("users").updateOne({ _id: new mongoose.Types.ObjectId(w.teacher.id) }, { $set: { faculty: faculty._id } });
  const raw = (over: Record<string, unknown> = {}) => ({
    title: "Cell structure", batches: [w.a._id.toString()], subjectId: w.bio._id.toString(), chapterId: "", topicId: "", teacherId: "",
    platform: "google_meet", meetingUrl: "https://meet.google.com/abc-defg-hij", notes: "", startAt: at(0), durationMin: "60", ...over,
  });
  /** Monday and Wednesday for two weeks: 4 classes. */
  const repeat = (over: Record<string, unknown> = {}) => parseRepeat({ repeat: "on", days: ["1", "3"], until: addDays(monday, 9), ...over }, at(0))!;
  const make = async (over: Record<string, unknown> = {}) => (await createSeries(classSchema.parse(raw()), repeat(over), w.admin, { teacher: faculty._id, approval: "approved" })).classes.map((c) => c._id.toString());
  return { ...w, faculty, raw, repeat, make };
}
const move = (startAt: string, over = {}) => rescheduleSchema.parse({ startAt, durationMin: "60", reason: "", ...over });

describe("scheduling a repeat", () => {
  it("checks the days and the last date", () => {
    const parse = (over: Record<string, unknown>) => () => parseRepeat({ repeat: "on", days: ["1"], until: addDays(monday, 7), ...over }, at(0));
    expect(parseRepeat({ days: ["1"] }, at(0))).toBeNull(); // not ticked
    expect(parse({})()!.starts).toHaveLength(2);
    expect(parse({ days: [] })).toThrow(FieldError);
    expect(parse({ until: "" })).toThrow(FieldError);
    expect(parse({ until: addDays(monday, 3) })).toThrow("fewer than 2");
    expect(parse({ until: addDays(monday, 200) })).toThrow("6 months");
  });

  it("makes ordinary classes that share a set, and tells nobody", async () => {
    const w = await world();
    const ids = await w.make();
    expect(await starts()).toEqual([at(0), at(2), at(7), at(9)]);
    expect(await LiveClass.distinct("series")).toHaveLength(1);
    expect(await seriesInfo(ids[1])).toMatchObject({ later: 2, summary: expect.stringMatching(/^Every Monday and Wednesday, 5:00 pm, .*\(4 classes\)$/) });
    expect(await EmailQueue.countDocuments()).toBe(0);
    const single = await createClass(classSchema.parse(w.raw({ startAt: at(4) })), w.admin);
    expect(await seriesInfo(single)).toBeNull();
  });

  it("lists clashing dates and schedules nothing, until they are left out or kept", async () => {
    const w = await world();
    await createClass(classSchema.parse(w.raw({ title: "Old class", startAt: at(2, "17:30") })), w.admin);
    const make = (over: Record<string, unknown>, input: Record<string, unknown> = {}) => createSeries(classSchema.parse(w.raw(input)), w.repeat(over), w.admin, { teacher: null, approval: "approved" });
    const err = await make({}).catch((e) => e);
    expect(err).toBeInstanceOf(ClashError);
    expect(err.message).toContain("1 of the dates clashes");
    expect(err.clashes).toEqual([expect.stringContaining('already has "Old class"')]);
    expect(await LiveClass.countDocuments()).toBe(1);
    expect(await make({ skipClashes: "on" })).toMatchObject({ skipped: 1, classes: { length: 3 } });
    await LiveClass.deleteMany({ title: "Cell structure" });
    expect((await make({}, { allowClash: "on" })).classes).toHaveLength(4);
  });
});

describe("changing a repeat", () => {
  it("moves this and all later classes, with one email and one notice", async () => {
    const w = await world();
    const ids = await w.make();
    const r = await rescheduleSeries(ids[1], move(at(3, "18:00"), { reason: "New time" }), "later", w.admin);
    expect(await starts()).toEqual([at(0), at(3, "18:00"), at(8, "18:00"), at(10, "18:00")]); // each a day later, at 6 pm
    expect(await LiveClass.countDocuments({ status: "rescheduled" })).toBe(3);
    const mails = await EmailQueue.find({ kind: "class_change" }).lean();
    expect(mails.length).toBe(r.emailed);
    expect(new Set(mails.map((m) => m.to)).size).toBe(mails.length);
    expect(mails.length).toBeGreaterThan(0);
    expect(mails[0].subject).toBe("Classes rescheduled: Cell structure");
    expect(mails[0].text).toContain("(3 classes)");
    expect(await Announcement.countDocuments()).toBe(1);
  });

  it("moves only one class when asked, and the set still knows it", async () => {
    const w = await world();
    const ids = await w.make();
    await rescheduleSeries(ids[1], move(at(4)), "one", w.admin);
    expect(await starts()).toEqual([at(0), at(4), at(7), at(9)]);
    expect((await EmailQueue.findOne({ kind: "class_change" }).lean())!.subject).toBe("Class rescheduled: Cell structure");
    expect(await seriesInfo(ids[0])).toMatchObject({ later: 3 });
  });

  it("changes nothing when any class would clash, and doesn't clash with itself", async () => {
    const w = await world();
    const ids = await w.make();
    await rescheduleSeries(ids[0], move(at(0, "17:30")), "later", w.admin); // overlaps its own old times
    await createClass(classSchema.parse(w.raw({ title: "Block", startAt: at(9, "20:00") })), w.admin);
    await expect(rescheduleSeries(ids[0], move(at(0, "20:00")), "later", w.admin)).rejects.toBeInstanceOf(ClashError);
    expect((await starts()).slice(0, 4)).toEqual([at(0, "17:30"), at(2, "17:30"), at(7, "17:30"), at(9, "17:30")]);
    await rescheduleSeries(ids[0], move(at(0, "20:00"), { allowClash: "on" }), "later", w.admin);
    expect((await starts())[0]).toBe(at(0, "20:00"));
  });

  it("refuses to put two classes of the set on top of each other", async () => {
    const w = await world();
    const ids = await w.make();
    await rescheduleSeries(ids[1], move(at(0, "19:00")), "one", w.admin); // now two on Monday
    await expect(rescheduleSeries(ids[0], move(at(0, "18:00")), "later", w.admin)).rejects.toThrow("at the same time");
  });

  it("cancels this and all later classes, leaving earlier ones and ones already cancelled", async () => {
    const w = await world();
    const ids = await w.make();
    await cancelSeries(ids[3], { reason: "Holiday" }, "one", w.admin);
    await EmailQueue.deleteMany({});
    const r = await cancelSeries(ids[1], { reason: "Course over" }, "later", w.admin);
    expect(r.changed).toHaveLength(2);
    expect(await starts()).toEqual([at(0)]);
    expect((await LiveClass.findById(ids[3]).lean())!.cancelReason).toBe("Holiday");
    const mails = await EmailQueue.find({ kind: "class_change" }).lean();
    expect(mails).toHaveLength(r.emailed);
    expect(mails[0].subject).toBe("Classes cancelled: Cell structure");
  });

  it("gives later classes only what was changed", async () => {
    const w = await world();
    const ids = await w.make();
    const edit = (over: object) => classUpdateSchema.parse(w.raw({ teacherId: w.faculty._id.toString(), ...over }));
    await updateSeries(ids[2], edit({ title: "Special topic" }), "one", w.admin);
    expect(await updateSeries(ids[1], edit({ meetingUrl: "https://meet.google.com/new-link-abc" }), "later", w.admin)).toBe(3);
    const rows = await LiveClass.find().sort({ startAt: 1 }).lean();
    expect(rows.map((c) => c.meetingUrl.slice(-12))).toEqual(["abc-defg-hij", "new-link-abc", "new-link-abc", "new-link-abc"]);
    expect(rows[2].title).toBe("Special topic");
    expect(await updateSeries(ids[1], edit({ meetingUrl: "https://meet.google.com/new-link-abc" }), "later", w.admin)).toBe(0);
  });
});

describe("a teacher's repeat", () => {
  it("is one request, approved in one go", async () => {
    const w = await world();
    const r = await requestClasses(classSchema.parse(w.raw()), w.repeat(), w.teacher);
    expect(r).toMatchObject({ count: 4, skipped: 0 });
    expect(await LiveClass.countDocuments({ approval: "pending", teacher: w.faculty._id })).toBe(4);
    const alerts = await EmailQueue.find({ kind: "team_class" }).lean();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].text).toContain("Every Monday and Wednesday, 5:00 pm");
    // Moving them while they wait tells no student.
    await teacherReschedule(r.id, move(at(0, "18:00")), w.teacher, "later");
    expect(await EmailQueue.countDocuments({ kind: "class_change" })).toBe(0);
    await approveClass(r.id, {}, w.admin);
    expect(await LiveClass.countDocuments({ approval: "approved" })).toBe(4);
    expect(await LiveClass.countDocuments({ previousStartAt: { $ne: [] } })).toBe(0);
    const told = await EmailQueue.find({ kind: "class_decision" }).lean();
    expect(told).toHaveLength(1);
    expect(told[0].text).toContain("(4 classes)");
    await expect(approveClass(r.id, {}, w.admin)).rejects.toThrow("isn't waiting");
  });

  it("can be declined or withdrawn as a whole, and no other teacher can touch it", async () => {
    const w = await world();
    const a = await requestClasses(classSchema.parse(w.raw()), w.repeat(), w.teacher);
    await expect(teacherCancel(a.id, { reason: "" }, w.teacher2, "later")).rejects.toThrow();
    await declineClass(a.id, { reason: "Exam week" }, w.admin);
    expect(await LiveClass.countDocuments({ approval: "declined", declineReason: "Exam week" })).toBe(4);
    expect(await EmailQueue.countDocuments({ kind: "class_decision" })).toBe(1);
    const b = await requestClasses(classSchema.parse(w.raw()), w.repeat(), w.teacher); // the times are free again
    await teacherCancel(b.id, { reason: "" }, w.teacher, "later");
    expect(await LiveClass.countDocuments({ approval: "pending", status: "cancelled" })).toBe(4);
    expect(await EmailQueue.countDocuments({ kind: "class_change" })).toBe(0);
  });

  it("can't take a batch's busy time, even with the admin's tick box", async () => {
    const w = await world();
    await createClass(classSchema.parse(w.raw({ title: "Old class", startAt: at(2) })), w.admin);
    await expect(requestClasses(classSchema.parse(w.raw({ allowClash: "on" })), w.repeat(), w.teacher)).rejects.toBeInstanceOf(ClashError);
    expect(await requestClasses(classSchema.parse(w.raw()), w.repeat({ skipClashes: "on" }), w.teacher)).toMatchObject({ count: 3, skipped: 1 });
    expect((await getClassAdmin((await LiveClass.findOne({ approval: "pending" }).lean())!._id.toString()))!.approval).toBe("pending");
    expect(istDateTime(at(0)).getTime()).toBeGreaterThan(Date.now());
  });
});
