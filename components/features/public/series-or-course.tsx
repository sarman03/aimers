import { Check, Minus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { SectionTitle } from "@/components/public-ui/heading";
import { Reveal } from "@/components/motion/motion";

const ROWS: { label: string; series: boolean }[] = [
  { label: "Test series with instant results and analysis", series: true },
  { label: "Live online classes", series: false },
  { label: "Recorded lectures", series: false },
  { label: "Study material", series: false },
  { label: "One-on-one mentorship", series: false },
];

function Mark({ yes }: { yes: boolean }) {
  const Icon = yes ? Check : Minus;
  return (
    <>
      <Icon aria-hidden className={yes ? "mx-auto h-5 w-5 text-emerald-700" : "mx-auto h-5 w-5 text-slate-400"} />
      <span className="sr-only">{yes ? "Included" : "Not included"}</span>
    </>
  );
}

/** What a course gives that a test series does not, for visitors who are not sure which to take. */
export function SeriesOrCourse() {
  return (
    <>
      <SectionTitle title="Want classes too?" description="A course includes its test series, so you don't need to buy both." action={<ButtonLink href="/courses" variant="outline">View courses</ButtonLink>} />
      <Reveal className="mt-8 overflow-hidden rounded-[20px] border border-navy-100 bg-white">
        <table className="w-full text-[15px]">
          <caption className="sr-only">What a test series and a course include</caption>
          <thead>
            <tr className="border-b border-navy-100 text-navy-900">
              <th scope="col" className="px-4 py-4 text-left font-semibold sm:px-6">What you get</th>
              <th scope="col" className="w-20 px-2 py-4 font-semibold sm:w-40">Test series</th>
              <th scope="col" className="w-20 bg-gold-50 px-2 py-4 font-semibold sm:w-40">Course</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.label} className="border-b border-navy-100 last:border-0">
                <th scope="row" className="px-4 py-3.5 text-left font-normal text-slate-700 sm:px-6">{r.label}</th>
                <td className="px-2 py-3.5 text-center"><Mark yes={r.series} /></td>
                <td className="bg-gold-50 px-2 py-3.5 text-center"><Mark yes /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Reveal>
    </>
  );
}
