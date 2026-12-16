import { Container } from "./container";

export function PageHero({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return (
    <section data-surface="dark" className="hero-backdrop py-14 text-white sm:py-20">
      <Container className="motion-safe:animate-fade-up">
        {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">{eyebrow}</p>}
        <h1 className="mt-2 max-w-3xl text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">{title}</h1>
        {description && <p className="mt-4 max-w-2xl text-base leading-relaxed text-navy-100 sm:text-lg">{description}</p>}
      </Container>
    </section>
  );
}
