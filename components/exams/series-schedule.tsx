import { Download } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { SeriesSchedule } from "@/lib/admin/catalog/series-schedule";
import { slugify } from "@/lib/slug";

export const schedulePageAlt = (title: string, i: number, pages: number) => `${title} schedule${pages > 1 ? `, page ${i + 1} of ${pages}` : ""}`;

/** The uploaded schedule: each page opens full size when tapped, and can be saved. */
export function SeriesScheduleView({ title, schedule }: { title: string; schedule: SeriesSchedule }) {
  const { images, updatedAt } = schedule;
  return (
    <>
      <p className="text-sm text-slate-600">Tap the schedule to open it full size.{updatedAt && ` Updated on ${formatDate(updatedAt)}.`}</p>
      <ul className="mt-4 grid gap-6">
        {images.map((src, i) => (
          <li key={src}>
            <a href={src} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[20px] border border-navy-100 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- served as-is from /media; its size is not known here */}
              <img src={src} alt={schedulePageAlt(title, i, images.length)} loading="lazy" className="mx-auto h-auto max-h-[80vh] w-full object-contain" />
              <span className="sr-only"> (opens full size in a new tab)</span>
            </a>
            <a href={src} download={`${slugify(title)}-schedule${images.length > 1 ? `-${i + 1}` : ""}.webp`} className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-navy-800 underline-offset-4 hover:underline">
              <Download aria-hidden className="h-4 w-4" /> Download{images.length > 1 && ` page ${i + 1}`}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
