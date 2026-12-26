import { describe, expect, it } from "vitest";
import { groupTopics } from "@/lib/content/syllabus-groups";

describe("topics by class", () => {
  it("splits at class headings and drops typed numbers", () => {
    expect(groupTopics(["CLASS 11 MATHEMATICS (10+1)", "1. Sets", "2) Relations", "Class XII", "10. Vector Algebra"])).toEqual([
      { title: "Class 11", topics: ["Sets", "Relations"] },
      { title: "Class 12", topics: ["Vector Algebra"] },
    ]);
  });

  it("keeps topics without a heading in order, and leaves other numbers and words alone", () => {
    expect(groupTopics(["Cells", "3D Geometry", "2.5 litres", "Classification", "Class 110"])).toEqual([{ title: "", topics: ["Cells", "3D Geometry", "2.5 litres", "Classification", "Class 110"] }]);
    expect(groupTopics(["Class 11"])).toEqual([]);
  });
});
