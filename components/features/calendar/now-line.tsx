"use client";

import { useEffect, useState } from "react";
import { minuteOfDay } from "@/lib/calendar/layout";
import { HOUR_PX } from "./style";

/** The current time across today's column, moved every minute. */
export function NowLine({ startHour, endHour, serverNow }: { startHour: number; endHour: number; serverNow: number }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const min = minuteOfDay(new Date(now).toISOString());
  if (min < startHour * 60 || min > endHour * 60) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-red-500" style={{ top: ((min - startHour * 60) / 60) * HOUR_PX }}>
      <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-red-500" />
    </span>
  );
}
