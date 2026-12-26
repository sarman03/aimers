import { groupTopics } from "@/lib/content/syllabus-groups";
import { cn } from "@/lib/utils";

/** One subject's topics, one under the other: Class 11 and Class 12 side by side on wide screens, one after the other on phones. */
export function SyllabusTopics({ items }: { items: string[] }) {
  const groups = groupTopics(items);
  return (
    <div className={cn("grid gap-x-8 gap-y-6 pb-6", groups.length > 1 && "sm:grid-cols-2")}>
      {groups.map((g, n) => (
        <div key={n}>
          {g.title && <h3 className="mb-3 text-sm font-bold text-gold-700">{g.title}</h3>}
          <ol className="grid gap-2 text-[15px] text-slate-600">
            {g.topics.map((t, i) => (
              <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)]">
                <span aria-hidden className="font-semibold tabular-nums text-navy-900">{i + 1}.</span>
                <span className="[overflow-wrap:anywhere]">{t}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
