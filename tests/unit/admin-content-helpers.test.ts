import { describe, expect, it } from "vitest";
import { z } from "zod";
import { collectRows, formatBlocks, linkField, optionalEmail, optionalUrl, parseBlocks } from "@/lib/admin/form-data";
import { istDateTime, toDateTimeInput } from "@/lib/admin/dates";
import { formatDateTime } from "@/lib/format";

describe("link fields", () => {
  it("accepts internal paths and http(s) URLs only", () => {
    const req = linkField("Button link", true);
    expect(req.parse(" /courses ")).toBe("/courses");
    expect(req.parse("https://aimers.in/x?y=1")).toBe("https://aimers.in/x?y=1");
    for (const bad of ["", "javascript:alert(1)", "//evil.com", "courses", "ftp://x"]) expect(req.safeParse(bad).success).toBe(false);
    expect(linkField("Link", false).parse("")).toBe("");
  });

  it("requires https for social links and validates emails", () => {
    expect(optionalUrl.parse("")).toBe("");
    expect(optionalUrl.parse("https://instagram.com/aimers")).toBe("https://instagram.com/aimers");
    expect(optionalUrl.safeParse("http://instagram.com/aimers").success).toBe(false);
    expect(optionalEmail.parse(" ")).toBe("");
    expect(optionalEmail.safeParse("not-an-email").success).toBe(false);
    expect(z.object({ e: optionalEmail }).parse({ e: "Hello@Aimers.in" })).toEqual({ e: "hello@aimers.in" });
  });
});

describe("collectRows", () => {
  it("reads numbered rows and skips blank ones", () => {
    const fd = new FormData();
    fd.append("item0_icon", "live");
    fd.append("item0_title", " Live classes ");
    fd.append("item0_description", "Ask questions");
    fd.append("item1_icon", "tests");
    fd.append("item1_title", "");
    fd.append("item1_description", "");
    expect(collectRows(fd, "item", ["icon", "title", "description"], 8, (r) => !r.title && !r.description)).toEqual([
      { icon: "live", title: "Live classes", description: "Ask questions" },
    ]);
  });
});

describe("headed text blocks", () => {
  it("parses '# Title' blocks with paragraph bodies and round-trips", () => {
    const text = "# Our philosophy\nConcepts first.\nThen practice.\n\n# Our method\nLive classes.";
    const parsed = parseBlocks(text);
    expect(parsed.blocks).toEqual([
      { title: "Our philosophy", body: "Concepts first. Then practice." },
      { title: "Our method", body: "Live classes." },
    ]);
    expect(parseBlocks(formatBlocks(parsed.blocks)).blocks).toEqual(parsed.blocks);
    expect(parseBlocks("text before any heading").error).toMatch(/Start with a heading/);
  });
});

describe("date-time helpers", () => {
  it("round-trips datetime-local values in India time", () => {
    const d = istDateTime("2027-01-10T09:30");
    expect(d.toISOString()).toBe("2027-01-10T04:00:00.000Z");
    expect(toDateTimeInput(d)).toBe("2027-01-10T09:30");
    expect(toDateTimeInput(null)).toBe("");
    expect(formatDateTime("2027-01-10T04:00:00.000Z")).toMatch(/^10 Jan 2027, 9:30\sam$/i);
  });
});
