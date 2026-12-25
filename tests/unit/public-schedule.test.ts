import { describe, expect, it } from "vitest";
import { firstDay, groupBy, periodView } from "@/lib/calendar/public-schedule";
import type { ScheduleEntry } from "@/lib/content/schedule";

const at = (day: string): ScheduleEntry => ({ kind: "class", day, time: "9:00 am", title: day, label: "Physics", teacher: "", batch: "" });
// 12 Jan 2027 is a Tuesday.
const list = ["2027-01-12", "2027-01-17", "2027-01-18", "2027-02-01", "2027-03-31"].map(at);
const days = (e: ScheduleEntry[]) => e.map((x) => x.day);

describe("the public schedule", () => {
  it("opens on the first day with something, and on the last once it is over", () => {
    expect(firstDay(list, "2026-12-25")).toBe("2027-01-12");
    expect(firstDay(list, "2027-01-13")).toBe("2027-01-17");
    expect(firstDay(list, "2027-06-01")).toBe("2027-03-31");
    expect(firstDay([], "2027-06-01")).toBe("2027-06-01");
  });

  it("shows Monday to Sunday, and jumps over empty weeks", () => {
    const week = periodView(list, "week", "2027-01-12");
    expect(week).toMatchObject({ label: "11 Jan to 17 Jan 2027", previous: null, next: "2027-01-18" });
    expect(days(week.entries)).toEqual(["2027-01-12", "2027-01-17"]);
    expect(periodView(list, "week", "2027-01-18")).toMatchObject({ previous: "2027-01-17", next: "2027-02-01" });
    expect(periodView(list, "week", "2027-03-31")).toMatchObject({ previous: "2027-02-01", next: null });
  });

  it("shows whole months only", () => {
    const month = periodView(list, "month", "2027-02-01");
    expect(month).toMatchObject({ label: "February 2027", previous: "2027-01-18", next: "2027-03-31" });
    expect(days(month.entries)).toEqual(["2027-02-01"]);
    expect(days(periodView(list, "month", "2027-03-02").entries)).toEqual(["2027-03-31"]);
  });

  it("groups in order", () => {
    expect(groupBy(list, (e) => e.day.slice(0, 7)).map((g) => [g.key, g.entries.length])).toEqual([["2027-01", 3], ["2027-02", 1], ["2027-03", 1]]);
  });
});
