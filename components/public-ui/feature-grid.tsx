import type { LucideIcon } from "lucide-react";
import { Stagger, StaggerItem } from "@/components/motion/motion";

export type Feature = { icon: LucideIcon; title: string; body: string };

/** A grid of what's included: icon, title and one line each. Titles are h3, under the page's section h2. */
export function FeatureGrid({ items }: { items: Feature[] }) {
  return (
    <Stagger as="ul" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ icon: Icon, title, body }) => (
        <StaggerItem as="li" key={title} className="group rounded-[20px] border border-navy-100 bg-white p-6 transition duration-300 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-[0_20px_40px_-24px_rgb(11_31_58/0.35)]">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-gold-200 transition group-hover:bg-gold-400 group-hover:text-night">
            <Icon aria-hidden className="h-5 w-5" />
          </span>
          <h3 className="mt-5 font-display text-xl font-bold leading-snug text-navy-900">{title}</h3>
          <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{body}</p>
        </StaggerItem>
      ))}
    </Stagger>
  );
}
