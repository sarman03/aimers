import { BookMarked, FileQuestion, FileText, History, Info, NotebookPen, Star } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { SectionTitle } from "@/components/public-ui/heading";
import { FeatureGrid } from "@/components/public-ui/feature-grid";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { listFreeResources } from "@/lib/content/resources";
import { buildMetadata } from "@/lib/seo";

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
      <PageHero title="Study material" description="Download course material from your dashboard, organised by subject, chapter and topic." />
      <Container className="py-16 sm:py-20">
        <SectionTitle title="What's included" />
        <div className="mt-10"><FeatureGrid items={TYPES} /></div>
        <Reveal className="mt-6 flex gap-3 rounded-[20px] bg-mist p-5 text-[15px] leading-relaxed text-navy-900 ring-1 ring-inset ring-navy-100">
          <Info aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" />
          <p>Course material is available to enrolled students for the batches they have joined. Free notes below are open to everyone.</p>
        </Reveal>
        {notes.length > 0 && (
          <section className="mt-20">
            <SectionTitle title="Free notes" />
            <Stagger className="mt-8 grid gap-4 md:grid-cols-2">{notes.map((r) => <StaggerItem key={r.id} className="h-full"><FreeResourceCard r={r} /></StaggerItem>)}</Stagger>
          </section>
        )}
      </Container>
    </>
  );
}
