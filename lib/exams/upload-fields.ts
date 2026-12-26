import { ANSWER_POLICIES, TEST_TYPES } from "@/lib/db/models/test";
import { ANSWER_POLICY_LABELS, TEST_TYPE_LABELS } from "./labels";

/** The test's own columns in an upload file, before the question columns. They are filled in the first question's row. */
export const TEST_COLUMNS = [
  "test_title", "test_series", "test_type", "duration_minutes", "opens_at", "closes_at", "attempts", "pass_mark", "free",
  "shuffle_questions", "shuffle_options", "skip_option", "show_answers", "instructions",
] as const;
export type TestColumn = (typeof TEST_COLUMNS)[number];

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const without = (s: string, word: string) => plain(s).replace(new RegExp(`\\b${word}\\b`, "g"), "").trim();

/** "Full-length test", "full length" and "mock" all mean the same type. Null when nothing matches. */
export function readTestType(v: string): (typeof TEST_TYPES)[number] | null {
  const name = without(v, "test");
  return TEST_TYPES.find((t) => t === name || without(TEST_TYPE_LABELS[t], "test") === name) ?? null;
}

export function readShowAnswers(v: string): (typeof ANSWER_POLICIES)[number] | null {
  const name = plain(v);
  if (name === "immediately") return "immediate";
  return ANSWER_POLICIES.find((p) => plain(p.replace("_", " ")) === name || plain(ANSWER_POLICY_LABELS[p]) === name) ?? null;
}

export function readYesNo(v: string): boolean | null {
  const s = plain(v);
  if (["yes", "y", "true", "1"].includes(s)) return true;
  if (["no", "n", "false", "0"].includes(s)) return false;
  return null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** The day at the start of a cell, as "YYYY-MM-DD", and whatever follows it. Null when it isn't a real date. */
function splitDay(v: string): { day: string; rest: string } | null {
  const s = v.trim().replace(/\s+/g, " ");
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/.exec(s);
  const dayFirst = /^(\d{1,2})[-/. ]([a-z]{3,9}|\d{1,2})[-/. ,]+(\d{4})(.*)$/i.exec(s);
  let y: number, m: number, d: number, rest: string;
  if (iso) [y, m, d, rest] = [Number(iso[1]), Number(iso[2]), Number(iso[3]), iso[4]];
  else if (dayFirst) {
    const month = /^\d/.test(dayFirst[2]) ? Number(dayFirst[2]) : MONTHS.indexOf(dayFirst[2].slice(0, 3).toLowerCase()) + 1;
    [y, m, d, rest] = [Number(dayFirst[3]), month, Number(dayFirst[1]), dayFirst[4]];
  } else return null;
  const real = new Date(Date.UTC(y, m - 1, d));
  if (real.getUTCFullYear() !== y || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return null;
  return { day: `${y}-${pad(m)}-${pad(d)}`, rest };
}

/** A day only, "YYYY-MM-DD", from "2027-01-10", "10/01/2027" (day first) or "10 Jan 2027". Null if it isn't one, or has a time. */
export function readDay(v: string): string | null {
  const d = splitDay(v);
  return d && !d.rest.trim() ? d.day : null;
}

/**
 * India time as "YYYY-MM-DDTHH:mm" from "2027-01-10 10:00", "10/01/2027 10:00 AM" (day first, as in India) or
 * "10 Jan 2027 10:00 AM". "date-only" when the time is missing, null when it isn't a real date.
 */
export function readDateTime(v: string): string | "date-only" | null {
  const split = splitDay(v);
  if (!split) return null;
  const { day, rest } = split;
  if (!rest.trim()) return "date-only";
  const time = /^[T, ]+(\d{1,2})[:.](\d{2})(?::\d{2})? ?(am|pm|a\.m\.|p\.m\.)?$/i.exec(rest);
  if (!time) return null;
  let h = Number(time[1]);
  const min = Number(time[2]);
  const half = time[3]?.[0].toLowerCase();
  if (half) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half === "p" ? 12 : 0);
  }
  if (h > 23 || min > 59) return null;
  return `${day}T${pad(h)}:${pad(min)}`;
}
