/** A course's syllabus is kept per subject. Each subject has one text box: one topic per line. */
export type SubjectTopics = { subjectId: string; items: string[] };

const PREFIX = "syllabus_";
const MAX_TOPICS = 200;
const MAX_TOPIC_LENGTH = 200;

/** The form field holding one subject's topics. */
export const syllabusField = (subjectId: string) => `${PREFIX}${subjectId}`;

/** Every syllabus box in a submitted form: subject id → text. */
export function syllabusTexts(fd: FormData): Record<string, string> {
  return Object.fromEntries([...fd.entries()].filter(([k]) => k.startsWith(PREFIX)).map(([k, v]) => [k.slice(PREFIX.length), String(v)]));
}

/** One topic per line; blank lines and a leading "-", "*", "•" or "#" are dropped. */
export function parseTopics(text: string): { items: string[]; error?: string } {
  const items = text.split(/\r?\n/).map((l) => l.trim().replace(/^(?:[-*•]|#+)\s*/, "")).filter(Boolean);
  if (items.length > MAX_TOPICS) return { items, error: `At most ${MAX_TOPICS} topics` };
  if (items.some((i) => i.length > MAX_TOPIC_LENGTH)) return { items, error: `Keep each topic to ${MAX_TOPIC_LENGTH} characters. Put one topic on each line.` };
  return { items };
}

export const formatTopics = (items: string[]): string => items.join("\n");
