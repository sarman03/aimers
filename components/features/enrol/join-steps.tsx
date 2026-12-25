import { cn } from "@/lib/utils";

const STEPS = (series: boolean) => [
  { title: "Create your free account", text: "No payment is needed to create it." },
  { title: `Confirm your ${series ? "test series" : "course"} and fee on WhatsApp`, text: "Our team tells you the exact fee before you pay." },
  { title: "Get access", text: `Once your payment is confirmed, your ${series ? "tests" : "live classes, recordings, tests and mentorship"} open.` },
];

/** The three steps to join, on the course and test series pages, in the Enrol dialog and on Login and Register. */
export function JoinSteps({ series = false, className }: { series?: boolean; className?: string }) {
  return (
    <div className={cn("text-left", className)}>
      <p className="font-display text-base font-bold text-navy-900">How to join</p>
      <ol className="mt-3 grid gap-3">
        {STEPS(series).map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-[13px] font-bold text-gold-200">{i + 1}</span>
            <span className="text-sm leading-6 text-slate-600"><strong className="block font-semibold text-navy-900">{s.title}</strong>{s.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
