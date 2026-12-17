import type { QuestionFilters } from "./questions";

type SP = Record<string, string | string[] | undefined> | URLSearchParams;
const FILTER_KEYS = ["q", "exam", "subject", "chapter", "topic", "difficulty", "author", "from"] as const;

/** Reads list filters from page search params or a request URL. */
export function readQuestionFilters(sp: SP): QuestionFilters {
  const get = (k: string) => {
    const v = sp instanceof URLSearchParams ? sp.get(k) : sp[k];
    return typeof v === "string" && v ? v : undefined;
  };
  const f: QuestionFilters = Object.fromEntries(FILTER_KEYS.map((k) => [k, get(k)]));
  f.archived = get("archived") === "1";
  f.page = Number(get("page") ?? 1) || 1;
  return f;
}

/** The query string for a filter set (without the page unless given). */
export function questionQuery(f: QuestionFilters, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]) q.set(k, f[k]!);
  if (f.archived) q.set("archived", "1");
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : "";
}
