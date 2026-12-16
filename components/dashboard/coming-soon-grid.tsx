import type { LucideIcon } from "lucide-react";

export function ComingSoonGrid({ items }: { items: { title: string; description: string; icon: LucideIcon }[] }) {
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ title, description, icon: Icon }) => (
        <li key={title} className="rounded-2xl border border-navy-100 bg-white p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <h2 className="mt-3 text-base font-bold">{title}</h2>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Coming soon</p>
        </li>
      ))}
    </ul>
  );
}
