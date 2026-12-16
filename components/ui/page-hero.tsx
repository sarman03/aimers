import { Container } from "./container";

export function PageHero({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return (
    <section className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-700 py-14 text-white sm:py-20">
      <Container>
        {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">{eyebrow}</p>}
        <h1 className="mt-2 max-w-3xl text-3xl font-extrabold text-white sm:text-4xl">{title}</h1>
        {description && <p className="mt-4 max-w-2xl text-base text-navy-100 sm:text-lg">{description}</p>}
      </Container>
    </section>
  );
}
