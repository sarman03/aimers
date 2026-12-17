import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";

/** Shortcut cards. With `href` the whole card is a link; without it the card shows "Coming soon". */
export function ComingSoonGrid({ items }: { items: { title: string; description: string; icon: LucideIcon; href?: string }[] }) {
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ title, description, icon: Icon, href }) => (
        <li
          key={title}
          className="group relative rounded-[20px] border border-navy-100 bg-white p-5 transition duration-300 has-[a]:hover:-translate-y-0.5 has-[a]:hover:border-gold-300 has-[a]:hover:shadow-[0_20px_40px_-24px_rgb(11_31_58/0.35)]"
        >
          <span className="flex items-start justify-between gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-gold-200"><Icon className="h-5 w-5" aria-hidden /></span>
            {href ? (
              <ArrowUpRight aria-hidden className="h-5 w-5 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-navy-900" />
            ) : (
              <span className="rounded-full bg-mist px-2.5 py-1 text-xs font-medium text-slate-500">Coming soon</span>
            )}
          </span>
          <h2 className="mt-4 font-display text-lg font-bold text-navy-900">
            {href ? <Link href={href} className="after:absolute after:inset-0">{title}</Link> : title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
        </li>
      ))}
    </ul>
  );
}
