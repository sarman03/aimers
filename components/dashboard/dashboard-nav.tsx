"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Horizontal, scrollable section nav for a dashboard area. The first item is the area's home and matches exactly. */
export function DashboardNav({ label, items }: { label: string; items: { href: string; label: string }[] }) {
  const path = usePathname();
  const home = items[0]?.href;
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-1 whitespace-nowrap">
        {items.map((i) => {
          const active = i.href === home ? path === home : path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold",
                  active ? "bg-navy-900 text-white" : "text-navy-800 hover:bg-navy-50",
                )}
              >
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
