import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Container } from "@/components/ui/container";
import { AnswerSheet } from "@/components/public-ui/answer-sheet";
import { TileGrid } from "@/components/public-ui/tile-grid";
import { cn } from "@/lib/utils";

const INCLUDED = ["Live classes on Google Meet", "Chapter-wise and full-length tests", "Results and analysis straight after each test", "Study material to read and download"];

/**
 * Login, register and guardian consent: a dark panel about what students get beside the white form card. On phones
 * the panel shrinks to a short line above the form.
 */
export function AuthCard({ title, subtitle, children, wide = false }: { title: string; subtitle: ReactNode; children?: ReactNode; wide?: boolean }) {
  return (
    <section data-surface="dark" className="night grain relative isolate overflow-hidden py-10 sm:py-16 lg:py-20">
      <TileGrid />
      <Container className={cn("relative grid gap-10 lg:gap-16", wide ? "items-start lg:grid-cols-[0.75fr_1.25fr]" : "max-w-6xl items-center lg:grid-cols-[1fr_minmax(0,28rem)]")}>
        <div className={cn("text-white", wide && "lg:sticky lg:top-32 lg:pt-6")}>
          <p className="font-display text-2xl font-bold leading-tight sm:text-3xl lg:text-[2.6rem] lg:leading-[1.08]">
            Your classes, tests and results in one place.
          </p>
          <ul className="mt-8 hidden space-y-4 lg:block">
            {INCLUDED.map((t) => (
              <li key={t} className="flex items-center gap-3 text-[15px] text-navy-100/85">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold-300/15 text-gold-200"><Check aria-hidden className="h-3.5 w-3.5" /></span>
                {t}
              </li>
            ))}
          </ul>
          {!wide && <AnswerSheet compact className="mt-12 hidden w-72 -rotate-2 lg:block" />}
        </div>
        <div className="rounded-[28px] bg-white p-6 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.6)] motion-safe:animate-fade-up sm:p-10" data-surface="light">
          <h1 className="font-display text-3xl font-bold text-navy-900 sm:text-4xl">{title}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{subtitle}</p>
          {children && <div className="mt-8">{children}</div>}
        </div>
      </Container>
    </section>
  );
}
