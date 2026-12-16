import { describe, expect, it } from "vitest";
import { formatSyllabus, parseSyllabus } from "@/lib/admin/catalog/syllabus";

describe("syllabus text format", () => {
  it("parses '# Section' headings with item lines", () => {
    const text = "# Biology\n- Cell structure\nGenetics\n\n# Chemistry\n* Mole concept\n";
    expect(parseSyllabus(text)).toEqual({
      sections: [
        { title: "Biology", items: ["Cell structure", "Genetics"] },
        { title: "Chemistry", items: ["Mole concept"] },
      ],
    });
  });

  it("explains items before any heading", () => {
    expect(parseSyllabus("Cell structure").error).toMatch(/Start with a heading/);
  });

  it("round-trips", () => {
    const sections = [{ title: "Physics", items: ["Motion", "Work"] }];
    expect(parseSyllabus(formatSyllabus(sections)).sections).toEqual(sections);
    expect(parseSyllabus("   ").sections).toEqual([]);
  });
});
