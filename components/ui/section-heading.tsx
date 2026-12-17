import { cn } from "@/lib/utils";
import { Reveal } from "@/components/motion/motion";

type Props = { eyebrow?: string; title: string; description?: string; align?: "left" | "center"; className?: string; headingId?: string };

export function SectionHeading({ eyebrow, title, description, align = "center", className, headingId }: Props) {
  return (
    <Reveal className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-700">{eyebrow}</p>}
      <h2 id={headingId} className="mt-2 text-2xl font-bold sm:text-3xl">{title}</h2>
      {description && <p className="mt-3 text-base text-slate-600">{description}</p>}
    </Reveal>
  );
}
