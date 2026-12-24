import type { ReactNode } from "react";
import { hourRange, placeDay } from "@/lib/calendar/layout";
import type { CalendarClass } from "@/lib/calendar/items";
import { cn } from "@/lib/utils";
import { ClassItem, type Open } from "./item";
import { NowLine } from "./now-line";
import { SlotLayer } from "./slot-layer";
import { HOUR_PX, type Colours } from "./style";

export type GridColumn = { key: string; head: ReactNode; day: string; today: boolean; classes: CalendarClass[]; /** Added to the schedule form's address. */ teacher?: string };

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 || h === 24 ? "am" : "pm"}`;

/** Hours down the side and one column per day (week) or per teacher (an admin's day). */
export function TimeGrid({ columns, strip, open, colours, scheduleBase, serverNow }: {
  columns: GridColumn[]; strip?: ReactNode; open: Open; colours: Colours;
  /** The "new class" page, when this person can schedule. Free slots then open it with the time filled in. */
  scheduleBase?: string;
  serverNow: number;
}) {
  const { start, end } = hourRange(columns.flatMap((c) => c.classes));
  const hours = Array.from({ length: end - start }, (_, i) => start + i);
  const template = { gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(${columns.length > 7 ? "9rem" : columns.length > 1 ? "7rem" : "0"}, 1fr))` };
  return (
    <div className="overflow-x-auto rounded-2xl border border-navy-100 bg-white" tabIndex={0} role="group" aria-label="Timetable">
      <div className="min-w-fit">
        <div className="grid border-b border-navy-100" style={template}>
          <span className="sticky left-0 z-20 bg-white" />
          {columns.map((c) => <div key={c.key} className="min-w-0 border-l border-navy-100 px-1.5 py-2 text-center">{c.head}</div>)}
        </div>
        {strip}
        <div className="relative grid" style={template}>
          <div className="sticky left-0 z-20 bg-white" aria-hidden style={{ height: hours.length * HOUR_PX }}>
            {hours.map((h, i) => <span key={h} className={cn("absolute right-2 text-xs tabular-nums text-slate-500", i === 0 ? "translate-y-0.5" : "-translate-y-1/2")} style={{ top: i * HOUR_PX }}>{hourLabel(h)}</span>)}
          </div>
          {columns.map((c) => (
            <div key={c.key} data-column={c.key} className={cn("relative border-l border-navy-100", c.today && columns.length === 7 && "bg-gold-50/40")} style={{ height: hours.length * HOUR_PX }}>
              {hours.slice(1).map((h, i) => <span key={h} aria-hidden className="absolute inset-x-0 border-t border-navy-50" style={{ top: (i + 1) * HOUR_PX }} />)}
              {scheduleBase && <SlotLayer base={scheduleBase} day={c.day} teacher={c.teacher} startHour={start} endHour={end} />}
              {placeDay(c.classes).map((p) => (
                <div
                  key={p.item.id}
                  className="absolute p-px"
                  style={{ top: ((p.startMin - start * 60) / 60) * HOUR_PX, height: Math.max(26, ((p.endMin - p.startMin) / 60) * HOUR_PX), left: `${(p.column / p.columns) * 100}%`, width: `${100 / p.columns}%` }}
                >
                  <ClassItem c={p.item} open={open} colours={colours} size="box" />
                </div>
              ))}
              {c.today && <NowLine startHour={start} endHour={end} serverNow={serverNow} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
