import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Avatar } from "@/components/ui/avatar";
import { PageHero } from "@/components/ui/page-hero";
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
      <PageHero
        title={f.name}
        description={f.title || undefined}
        crumbs={[{ label: "About us", href: "/about" }, { label: "Faculty", href: "/about#faculty" }, { label: f.name }]}
        media={<Avatar name={f.name} photo={f.photo} size={f.photo ? 240 : 128} className={f.photo ? "rounded-[28px] ring-1 ring-white/15" : "ring-4 ring-gold-300/40"} />}
      >
        {f.subjectsAtAimers.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {f.subjectsAtAimers.map((s) => (
              <li key={s} className="rounded-full bg-white/[0.07] px-3.5 py-1.5 text-sm font-medium text-white ring-1 ring-inset ring-white/10">{s}</li>
            ))}
          </ul>
        )}
      </PageHero>
      <Container className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[1.5fr_1fr] lg:gap-16">
        <Reveal from="left">
          <h2 className="font-display text-3xl font-bold text-navy-900">About {f.name.split(" ")[0]}</h2>
          <p className="mt-5 whitespace-pre-line text-[17px] leading-relaxed text-slate-700">{f.bio}</p>
        </Reveal>
        {facts.length > 0 && (
          <Reveal from="right" delay={0.08}>
            <dl className="divide-y divide-navy-100 rounded-[20px] bg-mist px-6 ring-1 ring-inset ring-navy-100">
              {facts.map(([label, value]) => (
                <div key={label} className="py-4">
                  <dt className="text-sm text-slate-500">{label}</dt>
                  <dd className="mt-1 font-medium text-navy-900">{value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        )}
      </Container>
    </>
  );
}
