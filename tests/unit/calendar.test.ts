import { describe, expect, it } from "vitest";
import { hourRange, minuteOfDay, placeDay, testBars, testDays } from "@/lib/calendar/layout";
import { calendarHref, calendarReturn, isDay, parseCalendar, rangeFor, rangeLabel, step, weekStart } from "@/lib/calendar/range";

const ist = (s: string) => new Date(`${s}:00+05:30`).toISOString();
const ID = "6b22b9097e321fa808a380d1";

describe("calendar ranges", () => {
  it("starts weeks on Monday, across months and years", () => {
    expect(weekStart("2027-01-03")).toBe("2026-12-28"); // a Sunday
    expect(weekStart("2027-01-04")).toBe("2027-01-04");
    const w = rangeFor("week", "2027-01-01");
    expect([w.days[0], w.days[6]]).toEqual(["2026-12-28", "2027-01-03"]);
    expect(w.from.toISOString()).toBe("2026-12-27T18:30:00.000Z"); // midnight in India
    expect(w.to.toISOString()).toBe("2027-01-03T18:30:00.000Z");
  });
  it("shows a month as whole weeks", () => {
    expect(rangeFor("month", "2027-02-14").days).toHaveLength(28); // starts on a Monday, 28 days
    expect(rangeFor("month", "2027-05-10").days).toHaveLength(42);
    expect(rangeFor("month", "2027-01-31").days[0]).toBe("2026-12-28");
  });
  it("steps by day, week and month without skipping short months", () => {
    expect(step("day", "2026-12-31", 1)).toBe("2027-01-01");
    expect(step("week", "2027-01-04", -1)).toBe("2026-12-28");
    expect(step("month", "2027-01-31", 1)).toBe("2027-02-28");
    expect(step("month", "2027-01-15", -1)).toBe("2026-12-15");
  });
  it("names what is shown", () => {
    expect(rangeLabel("day", "2027-01-12")).toBe("Tuesday 12 January 2027");
    expect(rangeLabel("week", "2027-01-12")).toBe("11 Jan to 17 Jan 2027");
    expect(rangeLabel("week", "2026-12-31")).toBe("28 Dec 2026 to 3 Jan 2027");
    expect(rangeLabel("month", "2027-01-12")).toBe("January 2027");
  });
});

describe("the calendar's address", () => {
  const now = new Date("2026-12-31T20:00:00Z"); // already 1 January in India
  it("falls back for anything missing or invalid", () => {
    expect(parseCalendar({}, { now, phone: false })).toMatchObject({ view: "week", date: "2027-01-01", item: "", teacher: "", status: "", mine: false });
    expect(parseCalendar({}, { now, phone: true }).view).toBe("day");
    expect(parseCalendar({ view: "year", date: "2027-02-30", teacher: "x", item: "class:1", status: "?", kind: ["a"] }, { now, phone: false })).toMatchObject({ view: "week", date: "2027-01-01", teacher: "", item: "", status: "", kind: "" });
    expect(isDay("2028-02-29")).toBe(true);
  });
  it("round-trips, and drops the open item unless given", () => {
    const s = parseCalendar({ view: "day", date: "2027-01-12", teacher: ID, item: `class:${ID}`, mine: "1" }, { now, phone: false });
    expect(s).toMatchObject({ teacher: ID, item: `class:${ID}`, mine: true });
    expect(calendarHref("/admin/calendar", s)).toBe(`/admin/calendar?view=day&date=2027-01-12&teacher=${ID}&mine=1`);
    expect(calendarHref("/admin/calendar", s, { item: `test:${ID}` })).toContain("item=test");
  });
  it("only returns to its own calendar", () => {
    expect(calendarReturn("/admin/calendar?view=day&item=x", "/admin/calendar", "cancelled")).toBe("/admin/calendar?view=day&done=cancelled");
    for (const bad of ["https://evil.com", "//evil.com", "/admin/calendarx", "/admin/calendar/../x", "/teacher/calendar?view=day", null]) expect(calendarReturn(bad, "/admin/calendar", "x")).toBeNull();
  });
});

describe("placing classes", () => {
  const c = (id: string, at: string, durationMin = 60) => ({ id, startAt: ist(`2027-01-12T${at}`), durationMin });
  const cols = (items: ReturnType<typeof c>[]) => Object.fromEntries(placeDay(items).map((p) => [p.item.id, `${p.column}/${p.columns}`]));
  it("reads India time and stretches the hours when needed", () => {
    expect(minuteOfDay(ist("2027-01-12T00:15"))).toBe(15);
    expect(hourRange([])).toEqual({ start: 8, end: 21 });
    expect(hourRange([c("a", "06:30"), c("b", "23:30")])).toEqual({ start: 6, end: 24 });
  });
  it("puts overlapping classes side by side and leaves the rest full width", () => {
    expect(cols([c("a", "10:00"), c("b", "11:00")])).toEqual({ a: "0/1", b: "0/1" });
    expect(cols([c("a", "10:00"), c("b", "10:30"), c("c", "11:00"), c("d", "12:00")])).toEqual({ a: "0/2", b: "1/2", c: "0/2", d: "0/1" });
    expect(cols([c("a", "10:00"), c("b", "10:00"), c("c", "10:00")])).toEqual({ a: "0/3", b: "1/3", c: "2/3" });
  });
});

describe("tests on the calendar", () => {
  const t = (id: string, s: string | null, e: string | null) => ({ id, windowStart: s && ist(s), windowEnd: e && ist(e) });
  const days = rangeFor("week", "2027-01-12").days;
  it("finds the days a test is on", () => {
    expect(testDays(t("a", "2027-01-11T09:00", "2027-01-13T00:00"))).toEqual({ first: "2027-01-11", last: "2027-01-12" });
    expect(testDays(t("a", null, "2027-01-13T18:00"))).toEqual({ first: "2027-01-13", last: "2027-01-13" });
    expect(testDays(t("a", "2027-01-13T18:00", null))).toEqual({ first: "2027-01-13", last: "2027-01-13" });
    expect(testDays(t("a", null, null))).toBeNull();
  });
  it("draws bars in lanes, cut at the edges of the week", () => {
    const bars = testBars([t("long", "2027-01-01T09:00", "2027-02-01T09:00"), t("a", "2027-01-11T09:00", "2027-01-12T18:00"), t("b", "2027-01-13T09:00", "2027-01-13T18:00"), t("gone", "2027-01-01T09:00", "2027-01-02T09:00")], days);
    expect(bars.map((b) => [b.item.id, b.from, b.to, b.lane, b.before, b.after])).toEqual([["long", 0, 6, 0, true, true], ["a", 0, 1, 1, false, false], ["b", 2, 2, 1, false, false]]);
  });
});
