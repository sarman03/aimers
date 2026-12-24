"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { istDateTime } from "@/lib/admin/dates";
import { formatTime } from "@/lib/format";
import { HOUR_PX } from "./style";

const HALF = HOUR_PX / 2;

/**
 * The free space behind the classes: click a half hour to schedule a class then. A shortcut for the mouse only; the
 * "Schedule class" button does the same from the keyboard. Times that have passed do nothing.
 */
export function SlotLayer({ base, day, teacher, startHour, endHour }: { base: string; day: string; teacher?: string; startHour: number; endHour: number }) {
  const router = useRouter();
  const [slot, setSlot] = useState<{ index: number; start: string } | null>(null);
  const at = (e: MouseEvent<HTMLDivElement>) => {
    const last = (endHour - startHour) * 2 - 1;
    const index = Math.min(last, Math.max(0, Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / HALF)));
    const min = startHour * 60 + index * 30;
    const start = `${day}T${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
    return istDateTime(start).getTime() > Date.now() ? { index, start } : null;
  };
  return (
    <div
      aria-hidden
      data-slots
      className={`absolute inset-0 ${slot ? "cursor-pointer" : ""}`}
      onMouseMove={(e) => { const next = at(e); if (next?.start !== slot?.start) setSlot(next); }}
      onMouseLeave={() => setSlot(null)}
      onClick={(e) => { const s = at(e); if (s) router.push(`${base}?start=${s.start}${teacher ? `&teacher=${teacher}` : ""}`); }}
    >
      {slot && (
        <span className="pointer-events-none absolute inset-x-0.5 flex items-center gap-1 rounded-lg border border-dashed border-navy-300 bg-navy-50 px-1.5 text-xs font-semibold text-navy-700" style={{ top: slot.index * HALF, height: HALF }}>
          <Plus className="h-3 w-3" /> {formatTime(istDateTime(slot.start).toISOString())}
        </span>
      )}
    </div>
  );
}
