import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";

type Section = { heading: string; body: string[] };

const anchor = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Policy pages: plain readable text with a sticky list of sections on desktop. No scroll animation (they are for reading). */
export function LegalPage({ title, updated, sections, draft = false }: { title: string; updated: string; sections: Section[]; /** Not approved yet: shows a notice. */ draft?: boolean }) {
  return (
    <>
      <PageHero title={title} description={`Last updated: ${updated}`} />
      <Container className="grid gap-12 py-16 sm:py-20 lg:grid-cols-[15rem_1fr] lg:gap-16">
        <nav aria-label="On this page" className="hidden lg:sticky lg:top-28 lg:block lg:self-start">
          <p className="font-display text-lg font-semibold text-navy-900">On this page</p>
          <ol className="mt-3 space-y-1 border-l border-navy-100">
            {sections.map((s) => (
              <li key={s.heading}>
                <a href={`#${anchor(s.heading)}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-[15px] text-slate-600 transition hover:border-gold-400 hover:text-navy-900">
                  {s.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="max-w-3xl">
          {draft && <p className="mb-10 rounded-[20px] bg-gold-50 px-5 py-4 text-[15px] text-gold-700 ring-1 ring-inset ring-gold-300/60">
            Draft policy — to be reviewed by Aimers&apos; legal adviser before launch.
          </p>}
          {sections.map((s) => (
            <section key={s.heading} id={anchor(s.heading)} className="mb-10 scroll-mt-28">
              <h2 className="font-display text-2xl font-bold text-navy-900">{s.heading}</h2>
              {s.body.map((p, i) => <p key={i} className="mt-3 text-[17px] leading-relaxed text-slate-700">{p}</p>)}
            </section>
          ))}
        </div>
      </Container>
    </>
  );
}
