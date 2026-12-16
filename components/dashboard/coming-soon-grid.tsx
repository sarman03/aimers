import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export function ComingSoonGrid({ items }: { items: { title: string; description: string; icon: LucideIcon; href?: string }[] }) {
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ title, description, icon: Icon, href }) => (
        <li key={title} className="relative rounded-2xl border border-navy-100 bg-white p-5 transition has-[a]:hover:border-gold-300 has-[a]:hover:shadow-md">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700"><Icon className="h-5 w-5" aria-hidden /></span>
          <h2 className="mt-3 text-base font-bold">
            {href ? <Link href={href} className="after:absolute after:inset-0">{title}</Link> : title}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
          <p className={href ? "mt-3 text-xs font-semibold uppercase tracking-wider text-gold-700" : "mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500"}>
            {href ? "Open →" : "Coming soon"}
          </p>
        </li>
      ))}
    </ul>
  );
}
