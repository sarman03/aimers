import { describe, expect, it } from "vitest";
import { istDateTime, toDateTimeInput } from "@/lib/admin/dates";
import { describeSchedule, movedStart, repeatStarts } from "@/lib/classes/repeat";
import { flashMessage } from "@/lib/ui/flash-messages";

describe("repeating class dates", () => {
  it("lists every chosen weekday from the first day to the last, both included", () => {
    // 18 January 2027 is a Monday.
    expect(repeatStarts("2027-01-18T17:00", ["1", "3"], "2027-01-27")).toEqual(["2027-01-18T17:00", "2027-01-20T17:00", "2027-01-25T17:00", "2027-01-27T17:00"]);
  });
  it("begins on the next chosen day when the first date isn't one", () => {
    expect(repeatStarts("2027-01-19T17:00", ["1"], "2027-02-01")).toEqual(["2027-01-25T17:00", "2027-02-01T17:00"]);
  });
  it("never runs past 6 months, and gives nothing for bad dates", () => {
    expect(repeatStarts("2027-01-18T17:00", ["1"], "2040-01-01")).toHaveLength(27);
    expect(repeatStarts("2027-01-18T17:00", ["1"], "")).toEqual([]);
    expect(repeatStarts("", ["1"], "2027-02-01")).toEqual([]);
  });
  it("describes a set in words", () => {
    const at = (...s: string[]) => s.map(istDateTime);
    expect(describeSchedule(at("2027-01-20T17:00", "2027-01-18T17:00", "2027-01-25T17:00"))).toBe("Every Monday and Wednesday, 5:00 pm, 18 Jan 2027 to 25 Jan 2027 (3 classes)");
    expect(describeSchedule(at("2027-01-18T17:00", "2027-01-25T18:00"))).toBe("Every Monday, different times, 18 Jan 2027 to 25 Jan 2027 (2 classes)");
    expect(describeSchedule(at("2027-01-18T17:00"))).toBe("18 Jan 2027, 5:00 pm");
  });
  it("moves later classes by the same days, to the same new time", () => {
    const from = istDateTime("2027-01-18T17:00");
    expect(toDateTimeInput(movedStart(istDateTime("2027-01-20T17:00"), from, "2027-01-19T18:30"))).toBe("2027-01-21T18:30");
    // One that had its own time comes along to the new one.
    expect(toDateTimeInput(movedStart(istDateTime("2027-02-01T09:00"), from, "2027-01-18T18:00"))).toBe("2027-02-01T18:00");
  });
  it("says how many were scheduled and left out", () => {
    expect(flashMessage("series_created", "20-2")).toBe("20 classes scheduled. 2 clashing dates were left out.");
    expect(flashMessage("series_requested", "8-0")).toBe("8 classes sent to the admin for approval.");
    expect(flashMessage("series_created", "x")).toBeUndefined();
  });
});
