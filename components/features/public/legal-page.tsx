import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";

type Section = { heading: string; body: string[] };

export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: Section[] }) {
  return (
    <>
      <PageHero title={title} description={`Last updated: ${updated}`} />
      <Container className="max-w-3xl py-14">
        <p className="mb-8 rounded-lg bg-gold-50 px-4 py-3 text-sm text-gold-700 ring-1 ring-gold-300/60">
          Draft policy — to be reviewed by Aimers&apos; legal adviser before launch.
        </p>
        {sections.map((s) => (
          <section key={s.heading} className="mb-8">
            <h2 className="text-xl font-bold">{s.heading}</h2>
            {s.body.map((p, i) => <p key={i} className="mt-3 leading-relaxed text-slate-700">{p}</p>)}
          </section>
        ))}
      </Container>
    </>
  );
}
