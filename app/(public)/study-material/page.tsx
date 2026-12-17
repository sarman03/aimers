import { BookMarked, FileQuestion, FileText, History, NotebookPen, Star } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { ButtonLink } from "@/components/ui/button";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { listFreeResources } from "@/lib/content/resources";
import { buildMetadata } from "@/lib/seo";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";

export const metadata = buildMetadata({
  title: "Study Material",
  description: "Chapter-wise notes, practice papers, previous-year papers and revision material.",
  path: "/study-material",
});

const TYPES = [
  { icon: FileText, title: "Chapter & topic-wise notes", body: "Clear, exam-focused notes prepared by our faculty." },
  { icon: NotebookPen, title: "Practice papers", body: "Worksheets to strengthen every chapter." },
  { icon: History, title: "Previous-year papers", body: "Past papers to understand the exam pattern." },
  { icon: Star, title: "Important questions", body: "Hand-picked questions that matter most." },
  { icon: FileQuestion, title: "Question banks", body: "Large question sets for thorough practice." },
  { icon: BookMarked, title: "Revision material", body: "Short notes for quick last-minute revision." },
];

export default async function StudyMaterialPage() {
  const notes = await listFreeResources({ type: "notes" });
  return (
    <>
      <PageHero eyebrow="Learn anywhere" title="Study material" description="Download course material from your dashboard, organised by subject, chapter and topic." />
      <Container className="py-14">
        <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TYPES.map(({ icon: Icon, title, body }) => (
            <StaggerItem key={title} className="rounded-2xl border border-navy-100 p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-50 text-gold-700"><Icon className="h-5 w-5" /></span>
              <h2 className="mt-4 text-lg font-bold">{title}</h2>
              <p className="mt-1.5 text-sm text-slate-600">{body}</p>
            </StaggerItem>
          ))}
        </Stagger>
        <Reveal as="div" className="mt-8 rounded-xl bg-navy-50 p-4 text-sm text-navy-900">
          Course material is available to enrolled students for the batches they have joined. Free notes below are open to everyone.
        </Reveal>
        {notes.length > 0 && (
          <section className="mt-12">
            <Reveal><h2 className="text-2xl font-bold">Free notes</h2></Reveal>
            <Stagger className="mt-5 grid gap-5 md:grid-cols-2">{notes.map((r) => <StaggerItem key={r.id} className="h-full"><FreeResourceCard r={r} /></StaggerItem>)}</Stagger>
          </section>
        )}
        <Reveal className="mt-14 text-center"><ButtonLink href="/courses" size="lg">Explore courses</ButtonLink></Reveal>
      </Container>
    </>
  );
}
