import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A strip that scrolls sideways forever (CSS only). The list is rendered twice; the copy is hidden from screen readers.
 * Pauses on hover and focus; with reduced motion it becomes a static, wrapped list.
 */
export function Marquee({ items, className, duration = 40 }: { items: ReactNode[]; className?: string; duration?: number }) {
  const row = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 items-center gap-3 pr-3">
      {items.map((item, i) => <li key={i} className="shrink-0">{item}</li>)}
    </ul>
  );
  return (
    <div className={cn("marquee overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]", className)}>
      <div className="marquee-track flex w-max" style={{ ["--marquee-duration" as string]: `${duration}s` }}>
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
