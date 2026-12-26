import Image from "next/image";
import Link from "next/link";
import { Check, ClipboardList, ShieldCheck } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { EnrolButton } from "@/components/features/enrol/enrol-button";
import { ExamIcon } from "@/components/features/public/exam-icon";
import type { TestSeriesSummary } from "@/lib/content/test-series";
import { formatValidity } from "@/lib/format";

const tests = (n: number) => `${n} ${n === 1 ? "test" : "tests"}`;

/** "49 tests scheduled", "3 tests ready, 46 scheduled", or that they are on the way: a series can be sold before its first test. */
export function testCountText({ testCount, plannedCount }: Pick<TestSeriesSummary, "testCount" | "plannedCount">): string {
  if (testCount === 0) return plannedCount > 0 ? `${tests(plannedCount)} scheduled` : "Tests are being added";
  return plannedCount > 0 ? `${tests(testCount)} ready, ${plannedCount} scheduled` : tests(testCount);
}

/** A test series to buy: exam, what is included, how many tests, how long, Enrol and View details. */
export function TestSeriesCard({ s }: { s: TestSeriesSummary }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-[20px] border border-navy-100 bg-white transition duration-300 hover:border-gold-300 hover:shadow-[0_28px_56px_-28px_rgb(11_31_58/0.4)]">
      {s.thumbnail ? (
        // Banners carry their own text, so show the whole 16:9 image with nothing on top of it.
        <>
          <div className="relative aspect-video bg-night"><Image src={s.thumbnail} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" /></div>
          <h3 className="px-5 pt-5 font-display text-2xl font-bold leading-snug text-navy-900 sm:px-6 sm:pt-6">{s.title}</h3>
        </>
      ) : (
        <div className="night relative px-5 pb-5 pt-5 text-white sm:px-6">
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-gold-200">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-300 text-night"><ExamIcon slug={s.category.slug} className="h-3.5 w-3.5" /></span>
            {s.category.shortName}
          </p>
          <h3 className="mt-3 font-display text-2xl font-bold leading-snug text-white">{s.title}</h3>
        </div>
      )}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <ul className="grid gap-2 text-[15px] text-navy-900">
          <li className="flex items-center gap-2.5"><ClipboardList aria-hidden className="h-4 w-4 shrink-0 text-gold-700" />{testCountText(s)}</li>
          <li className="flex items-center gap-2.5"><ShieldCheck aria-hidden className="h-4 w-4 shrink-0 text-gold-700" />{formatValidity(s.validityDays)}</li>
        </ul>
        {s.highlights.length > 0 && (
          <ul className="mt-4 grid gap-2 border-t border-navy-100 pt-4 text-[15px] text-slate-600">
            {s.highlights.slice(0, 4).map((h) => <li key={h} className="flex gap-2.5"><Check aria-hidden className="mt-1 h-4 w-4 shrink-0 text-emerald-700" />{h}</li>)}
          </ul>
        )}
        <div className="mt-auto grid gap-3 pt-6 sm:grid-cols-2">
          <EnrolButton slug={s.slug} series name={s.title} className="w-full" />
          <Link href={`/test-series/${s.slug}`} className={buttonClasses({ variant: "outline", size: "lg", className: "w-full" })}>View details<span className="sr-only"> of {s.title}</span></Link>
        </div>
      </div>
    </article>
  );
}
