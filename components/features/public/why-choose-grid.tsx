import { BookOpen, ClipboardCheck, GraduationCap, Headphones, IndianRupee, ListChecks, TrendingUp, Video } from "lucide-react";
import { Stagger, StaggerItem } from "@/components/motion/motion";
import type { SiteContentMap, WhyIcon } from "@/lib/content/site-content";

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

export function WhyChooseGrid({ items }: { items: SiteContentMap["whyChoose"]["items"] }) {
  return (
    <Stagger className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? GraduationCap;
        return (
          <StaggerItem key={item.title} className="h-full">
            <div className="group h-full rounded-2xl border border-navy-100 bg-white p-4 transition duration-200 hover:border-gold-300 hover:shadow-lg hover:shadow-navy-900/5 sm:p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700 ring-1 ring-gold-100 transition duration-300 group-hover:bg-navy-900 group-hover:text-gold-300 sm:h-11 sm:w-11">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-[15px] font-bold leading-snug sm:mt-4 sm:text-base">{item.title}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-600 sm:mt-1.5 sm:text-sm">{item.description}</p>
            </div>
          </StaggerItem>
        );
      })}
    </Stagger>
  );
}
