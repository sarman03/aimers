"use client";

import { useEffect, useState } from "react";
import { Video } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { formatTime } from "@/lib/format";

/**
 * Links to the join route (never to the meeting itself). Re-checks the time every 15 seconds so a page left open
 * enables the button when the class opens. The server checks again on click.
 */
export function JoinButton({ classId, title, opensAt, endAt, serverNow }: { classId: string; title: string; opensAt: string; endAt: string; serverNow: number }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (now >= Date.parse(endAt)) return <span className="text-sm font-semibold text-slate-600">Class ended</span>;
  if (now < Date.parse(opensAt)) {
    return (
      <span aria-disabled="true" className={buttonClasses({ variant: "outline", className: "cursor-not-allowed opacity-70" })}>
        <Video aria-hidden className="h-4 w-4" /> Join opens {formatTime(opensAt)}
      </span>
    );
  }
  return (
    <a href={`/api/classes/${classId}/join`} target="_blank" rel="noopener noreferrer" className={buttonClasses({})}>
      <Video aria-hidden className="h-4 w-4" /> Join class<span className="sr-only">: {title} (opens in a new tab)</span>
    </a>
  );
}
