import type { ReactNode } from "react";

export type WelcomeStat = { label: string; value: ReactNode; hint?: ReactNode };

/** The dark panel at the top of each dashboard home: the greeting (the page's h1) and a few real figures. */
export function WelcomePanel({ title, text, stats, children }: { title: string; text: string; stats: WelcomeStat[]; children?: ReactNode }) {
  return (
    <section data-surface="dark" className="night grain relative overflow-hidden rounded-[28px] text-white print:hidden">
      <div className="relative p-6 sm:p-8 lg:p-10">
        <h1 className="font-display text-3xl font-bold leading-tight text-white sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-navy-100/75 sm:text-base">{text}</p>
        {children}
        {stats.length > 0 && (
          <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col rounded-[20px] bg-white/[0.06] p-4 ring-1 ring-inset ring-white/10 sm:p-5">
                <dt className="text-[13px] text-navy-100/70">{s.label}</dt>
                <dd className="order-first font-display text-2xl font-bold tabular-nums text-white sm:text-3xl">{s.value}</dd>
                {s.hint && <dd className="mt-1 text-[13px] text-gold-200">{s.hint}</dd>}
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
