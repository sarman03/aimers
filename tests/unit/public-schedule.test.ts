import { describe, expect, it } from "vitest";
import { bySubject, firstDay, groupBy, stepState, weekView } from "@/lib/calendar/public-schedule";
import { formatDayRange } from "@/lib/calendar/range";
import type { ScheduleEntry } from "@/lib/content/schedule";

const at = (day: string, over: Partial<ScheduleEntry> = {}): ScheduleEntry => ({
  kind: "class", day, toDay: day, time: "9:00 am", title: day, label: "", subject: "Physics", unit: null, syllabus: "", teacher: "", batch: "", ...over,
});
// 12 Jan 2027 is a Tuesday.
const list = ["2027-01-12", "2027-01-17", "2027-01-18", "2027-02-01", "2027-03-31"].map((d) => at(d));
const days = (e: ScheduleEntry[]) => e.map((x) => x.day);

describe("the schedule by week", () => {
  it("opens on the first day with something, and on the last once it is over", () => {
    expect(firstDay(list, "2026-12-25")).toBe("2027-01-12");
    expect(firstDay(list, "2027-01-13")).toBe("2027-01-17");
    expect(firstDay(list, "2027-06-01")).toBe("2027-03-31");
    expect(firstDay([], "2027-06-01")).toBe("2027-06-01");
    // A chapter that is still running counts today.
    expect(firstDay([at("2027-01-12", { toDay: "2027-02-10" }), at("2027-02-20")], "2027-02-03")).toBe("2027-02-03");
  });

  it("shows Monday to Sunday, and jumps over empty weeks", () => {
    const week = weekView(list, "2027-01-12");
    expect(week).toMatchObject({ label: "11 Jan to 17 Jan 2027", previous: null, next: "2027-01-18" });
    expect(days(week.entries)).toEqual(["2027-01-12", "2027-01-17"]);
    expect(weekView(list, "2027-01-18")).toMatchObject({ previous: "2027-01-17", next: "2027-02-01" });
    expect(weekView(list, "2027-03-31")).toMatchObject({ previous: "2027-02-01", next: null });
  });

  it("shows a chapter in every week it runs, without skipping one", () => {
    const long = [at("2027-01-12", { toDay: "2027-01-27" })];
    const weeks: string[] = [];
    for (let day: string | null = "2027-01-12"; day; day = weekView(long, day).next) weeks.push(weekView(long, day).label);
    expect(weeks).toEqual(["11 Jan to 17 Jan 2027", "18 Jan to 24 Jan 2027", "25 Jan to 31 Jan 2027"]);
    expect(weekView(long, "2027-01-27").previous).toBe("2027-01-24");
    expect(weekView(long, "2027-01-20").entries).toHaveLength(1);
  });

  it("groups in order", () => {
    expect(groupBy(list, (e) => e.day.slice(0, 7)).map((g) => [g.key, g.entries.length])).toEqual([["2027-01", 3], ["2027-02", 1], ["2027-03", 1]]);
  });
});

describe("the schedule by subject", () => {
  it("puts a chapter's classes, PYQs and test together, and leaves out what isn't in the plan", () => {
    const plan = [
      at("2027-01-12", { kind: "classes", toDay: "2027-01-15", title: "Cell", unit: "Cell", subject: "Biology" }),
      at("2027-01-12", { kind: "classes", toDay: "2027-01-13", title: "Sets", unit: "", subject: "Mathematics" }),
      at("2027-01-14"),
      at("2027-01-16", { kind: "pyq", title: "Cell PYQs", unit: "cell", subject: "Biology" }),
      at("2027-01-18", { kind: "test", title: "Biology test 1", unit: "Cell", subject: "Biology" }),
      at("2027-01-19", { kind: "classes", title: "Tissues", unit: "Tissues", subject: "Biology" }),
    ];
    expect(bySubject(plan).map((s) => [s.subject, s.units.map((u) => [u.name, u.day, u.toDay, u.steps.map((e) => e.kind)])])).toEqual([
      ["Biology", [["Cell", "2027-01-12", "2027-01-18", ["classes", "pyq", "test"]], ["Tissues", "2027-01-19", "2027-01-19", ["classes"]]]],
      ["Mathematics", [["Sets", "2027-01-12", "2027-01-13", ["classes"]]]],
    ]);
  });
  it("knows what is over, running and still to come", () => {
    const e = { day: "2027-01-12", toDay: "2027-01-15" };
    expect(["2027-01-11", "2027-01-12", "2027-01-15", "2027-01-16"].map((t) => stepState(e, t))).toEqual(["next", "now", "now", "done"]);
  });
  it("writes days without repeating the month", () => {
    expect(formatDayRange("2027-01-12", "2027-01-15")).toBe("12 to 15 January");
    expect(formatDayRange("2027-01-30", "2027-02-03")).toBe("30 January to 3 February");
    expect(formatDayRange("2027-01-16", "2027-01-16")).toBe("16 January");
  });
});
