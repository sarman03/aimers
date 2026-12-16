import { BookOpen, ClipboardCheck, GraduationCap, Headphones, IndianRupee, ListChecks, TrendingUp, Video } from "lucide-react";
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
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? GraduationCap;
        return (
          <div key={item.title} className="rounded-2xl border border-navy-100 bg-white p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
              <Icon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-bold">{item.title}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{item.description}</p>
          </div>
        );
      })}
    </div>
  );
}
