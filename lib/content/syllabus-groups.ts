/** Topics under one class. `title` is empty for topics that come before any class heading. */
export type TopicGroup = { title: string; topics: string[] };

const CLASS_LINE = /^class\s*(11|12|xi{1,2})(?![a-z0-9])/i;
const CLASS_NAME: Record<string, string> = { "11": "Class 11", xi: "Class 11", "12": "Class 12", xii: "Class 12" };

/**
 * Splits a subject's lines at "Class 11 …" and "Class 12 …" headings. Typed numbers ("3. Matrices") are dropped,
 * because the page numbers each list itself.
 */
export function groupTopics(items: string[]): TopicGroup[] {
  const groups: TopicGroup[] = [];
  for (const line of items) {
    const heading = CLASS_LINE.exec(line);
    if (heading) groups.push({ title: CLASS_NAME[heading[1].toLowerCase()], topics: [] });
    else {
      if (groups.length === 0) groups.push({ title: "", topics: [] });
      groups[groups.length - 1].topics.push(line.replace(/^\d{1,2}[.)]\s+/, ""));
    }
  }
  return groups.filter((g) => g.topics.length > 0);
}
