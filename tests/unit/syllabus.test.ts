import { describe, expect, it } from "vitest";
import { formatTopics, parseTopics, syllabusField, syllabusTexts } from "@/lib/admin/catalog/syllabus";

describe("a subject's topics", () => {
  it("takes one topic per line and drops blank lines and list marks", () => {
    expect(parseTopics("- Cell structure\nGenetics\r\n\n* Plants\n• Animals\n# Ecology\n  \n1. Enzymes")).toEqual({
      items: ["Cell structure", "Genetics", "Plants", "Animals", "Ecology", "1. Enzymes"],
    });
    expect(parseTopics("   ").items).toEqual([]);
  });

  it("limits the number and length of topics", () => {
    expect(parseTopics("a\n".repeat(200)).error).toBeUndefined();
    expect(parseTopics("a\n".repeat(201)).error).toMatch(/At most 200/);
    expect(parseTopics("a".repeat(201)).error).toMatch(/one topic on each line/);
  });

  it("round-trips", () => {
    expect(parseTopics(formatTopics(["Motion", "Work"])).items).toEqual(["Motion", "Work"]);
  });

  it("reads each subject's box from a form", () => {
    const fd = new FormData();
    fd.set("title", "x");
    fd.set(syllabusField("abc"), "Cells");
    fd.set(syllabusField("def"), "");
    expect(syllabusTexts(fd)).toEqual({ abc: "Cells", def: "" });
  });
});
