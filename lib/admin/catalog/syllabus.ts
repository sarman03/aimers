import type { SyllabusSection } from "@/lib/content/types";

/**
 * The admin edits the syllabus as plain text:
 *   # Section title
 *   - item (the "- " or "* " is optional)
 */
export function parseSyllabus(text: string): { sections: SyllabusSection[]; error?: string } {
  const sections: SyllabusSection[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const title = line.replace(/^#+\s*/, "");
      if (title) sections.push({ title, items: [] });
      continue;
    }
    const item = line.replace(/^[-*•]\s*/, "");
    if (sections.length === 0) return { sections: [], error: 'Start with a heading line such as "# Biology", then list topics below it.' };
    sections[sections.length - 1].items.push(item);
  }
  return { sections };
}

export function formatSyllabus(sections: SyllabusSection[]): string {
  return sections.map((s) => [`# ${s.title}`, ...s.items.map((i) => `- ${i}`)].join("\n")).join("\n\n");
}
