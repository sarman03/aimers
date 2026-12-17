import { BookOpen, ClipboardCheck, GraduationCap, Headphones, IndianRupee, ListChecks, TrendingUp, Video } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/public-ui/heading";
import type { SiteContentMap, WhyIcon } from "@/lib/content/site-content";
import { Stagger, StaggerItem } from "@/components/motion/motion";

const ICONS: Record<WhyIcon, typeof Video> = {
  faculty: GraduationCap,
  live: Video,
  tests: ClipboardCheck,
  practice: ListChecks,
  analysis: TrendingUp,
  material: BookOpen,
  affordable: IndianRupee,
  support: Headphones,
};

/** The reasons as a two-column list on a dark band: icon, title and one line each. */
export function WhyChoose({ content }: { content: SiteContentMap["whyChoose"] }) {
  return (
    <section data-surface="dark" className="night grain relative overflow-hidden py-20 text-white sm:py-28">
      <Container className="relative grid gap-12 lg:grid-cols-[0.9fr_1.4fr] lg:gap-20">
        <SectionTitle dark title={content.title} description={content.description} className="lg:sticky lg:top-28 lg:self-start" />
        <Stagger as="ul" step={0.07} className="grid gap-x-10 gap-y-9 sm:grid-cols-2">
          {content.items.map((item) => {
            const Icon = ICONS[item.icon] ?? GraduationCap;
            return (
              <StaggerItem as="li" key={item.title} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-300/10 text-gold-200 ring-1 ring-inset ring-gold-300/25">
                  <Icon aria-hidden className="h-5 w-5" />
                </span>
                <span>
                  <h3 className="font-display text-lg font-semibold text-white">{item.title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-navy-100/70">{item.description}</p>
                </span>
              </StaggerItem>
            );
          })}
        </Stagger>
      </Container>
    </section>
  );
}
