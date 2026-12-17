import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getFaculty, listFaculty } from "@/lib/content/people";
import { buildMetadata } from "@/lib/seo";
import { Reveal } from "@/components/motion/motion";

const PLACEHOLDER = "__placeholder__";

// Blocking route: the page must resolve the slug before responding so unknown slugs return a real 404 status.
export const instant = false;

export async function generateStaticParams() {
  const faculty = await listFaculty();
  return faculty.length > 0 ? faculty.map((f) => ({ slug: f.slug })) : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: PageProps<"/faculty/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const f = slug === PLACEHOLDER ? null : await getFaculty(slug);
  if (!f) return buildMetadata({ title: "Faculty not found", path: `/faculty/${slug}`, noIndex: true });
  return buildMetadata({ title: f.name, description: f.bio || `${f.name} — faculty at Aimers.`, path: `/faculty/${f.slug}` });
}

export default async function FacultyProfilePage({ params }: PageProps<"/faculty/[slug]">) {
  const { slug } = await params;
  const f = slug === PLACEHOLDER ? null : await getFaculty(slug);
  if (!f) notFound();

  const facts = [
    ["Qualifications", f.qualifications],
    ["University", f.university],
    ["Specialisation", f.specialisation],
    ["Teaching experience", f.experience],
    ["Academic background", f.background],
  ].filter(([, v]) => v);

  return (
    <>
      <section data-surface="dark" className="hero-backdrop py-14 text-white">
        <Container className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
          <Avatar name={f.name} photo={f.photo} size={128} className="ring-4 ring-gold-500/40" />
          <div>
            <h1 className="text-3xl font-extrabold text-white sm:text-4xl">{f.name}</h1>
            {f.title && <p className="mt-1 font-medium text-gold-300">{f.title}</p>}
            {f.subjectsAtAimers.length > 0 && (
              <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                {f.subjectsAtAimers.map((s) => <Badge key={s} tone="gold">{s}</Badge>)}
              </div>
            )}
          </div>
        </Container>
      </section>
      <Container className="grid gap-10 py-12 lg:grid-cols-[1.5fr_1fr]">
        <Reveal from="left">
          <h2 className="text-2xl font-bold">About</h2>
          <p className="mt-4 whitespace-pre-line leading-relaxed text-slate-700">{f.bio}</p>
        </Reveal>
        {facts.length > 0 && (
          <Reveal from="right" delay={0.08}>
          <dl className="space-y-4 rounded-2xl border border-navy-100 p-6">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
                <dd className="mt-1 text-navy-900">{value}</dd>
              </div>
            ))}
          </dl>
          </Reveal>
        )}
      </Container>
    </>
  );
}
