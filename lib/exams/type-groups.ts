import type { TEST_TYPES } from "@/lib/db/models/test";

type TestType = (typeof TEST_TYPES)[number];

/** Test types as students choose between them. Used for the headings on a series page and the filter on the Tests page. */
export const TYPE_GROUPS = [
  { key: "full", title: "Full-length tests", label: "Full-length", types: ["mock"] },
  { key: "subject", title: "Subject tests", label: "Subject", types: ["subject"] },
  { key: "chapter", title: "Chapter and topic tests", label: "Chapter", types: ["chapter", "topic"] },
  { key: "pyq", title: "Previous-year papers", label: "Previous-year", types: ["pyq"] },
  { key: "other", title: "Other tests", label: "Other", types: ["live", "practice", "special"] },
] as const satisfies readonly { key: string; title: string; label: string; types: readonly TestType[] }[];

export type TypeGroupKey = (typeof TYPE_GROUPS)[number]["key"];

export const typeGroupOf = (type: TestType): TypeGroupKey => TYPE_GROUPS.find((g) => (g.types as readonly TestType[]).includes(type))?.key ?? "other";
