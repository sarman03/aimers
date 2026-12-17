import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/motion/motion";

type Props = { title: string; description?: ReactNode; action?: ReactNode; dark?: boolean; className?: string; id?: string };

/** Section title for the public site: left-aligned, large, with an optional link on the right. No eyebrow label. Rises into view on scroll. */
export function SectionTitle({ title, description, action, dark = false, className, id }: Props) {
  return (
    <Reveal className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="max-w-2xl">
        <h2 id={id} className={cn("font-display text-3xl font-bold leading-[1.08] sm:text-[2.6rem]", dark ? "text-white" : "text-navy-900")}>{title}</h2>
        {description && <p className={cn("mt-3 text-base leading-relaxed sm:text-lg", dark ? "text-navy-100/80" : "text-slate-600")}>{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </Reveal>
  );
}
