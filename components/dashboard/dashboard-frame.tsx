"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  BarChart3, BookOpen, CalendarClock, CalendarDays, ClipboardCheck, ExternalLink, FileText, GraduationCap, Inbox, Layers, LayoutDashboard,
  LayoutTemplate, LifeBuoy, Library, ListChecks, Megaphone, Menu, MessageSquareHeart, MonitorPlay, Presentation, Receipt, Route, Settings, UserPlus, UserSquare, Users, X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = {
  home: LayoutDashboard, courses: BookOpen, classes: CalendarClock, tests: ClipboardCheck, series: ListChecks, reports: BarChart3, materials: FileText,
  announcements: Megaphone, payments: Receipt, support: LifeBuoy, students: Users, teachers: Presentation, questions: Library,
  categories: GraduationCap, subjects: Layers, faculty: UserSquare, website: LayoutTemplate, enquiries: Inbox, feedback: MessageSquareHeart,
  lectures: MonitorPlay, requests: UserPlus, settings: Settings, calendar: CalendarDays, plan: Route,
} as const;

export type NavIcon = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: NavIcon; group?: string };

type Props = { area: string; items: NavItem[]; userMenu: ReactNode; children: ReactNode };

/**
 * The dashboard frame. One <nav> serves both layouts: a fixed sidebar from lg up, and a slide-in drawer on smaller
 * screens (closed = `invisible`, so it is neither visible nor focusable). The top bar with "Sign out" is always shown.
 */
export function DashboardFrame({ area, items, userMenu, children }: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const home = items[0]?.href;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Group consecutive items under their heading (the first group has none).
  const groups: { title?: string; items: NavItem[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.title === item.group) last.items.push(item);
    else groups.push({ title: item.group, items: [item] });
  }

  return (
    <div className="theme-app min-h-screen bg-mist print:bg-white">
      {/* Backdrop for the phone drawer */}
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={cn("fixed inset-0 z-40 bg-night/50 backdrop-blur-sm transition-opacity lg:hidden print:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")}
      />

      <aside
        id="dashboard-nav"
        data-surface="dark"
        className={cn(
          "night fixed inset-y-0 left-0 z-50 flex w-72 flex-col text-white transition-[transform,visibility] duration-300 print:hidden",
          "lg:visible lg:w-64 lg:translate-x-0",
          open ? "visible translate-x-0" : "invisible -translate-x-full",
        )}
      >
        <div className="flex h-20 items-center justify-between gap-3 px-5">
          <Link href="/" aria-label="Aimers by Armaan Sood: website" className="inline-flex shrink-0">
            <Image src="/brand/logo-light.png" alt="Aimers by Armaan Sood" width={341} height={240} className="h-12 w-auto" priority />
          </Link>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="flex h-11 w-11 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 lg:hidden">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        <p className="px-5 font-display text-sm font-semibold text-gold-200">{area} dashboard</p>

        <nav aria-label={area} className="mt-4 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin]">
          {groups.map((g, gi) => (
            <div key={g.title ?? `g${gi}`} className={gi > 0 ? "mt-5" : ""}>
              {g.title && <p className="px-3 pb-1.5 text-[13px] font-medium text-navy-100/50">{g.title}</p>}
              <ul className="space-y-0.5">
                {g.items.map((i) => {
                  const Icon = ICONS[i.icon];
                  const active = i.href === home ? path === home : path === i.href || path.startsWith(`${i.href}/`);
                  return (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "busy-mark group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition",
                          active ? "bg-white/[0.09] text-white" : "text-navy-100/75 hover:bg-white/[0.05] hover:text-white",
                        )}
                      >
                        {active && <span aria-hidden className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-gold-300" />}
                        <Icon aria-hidden className={cn("h-[18px] w-[18px] shrink-0", active ? "text-gold-200" : "text-navy-100/50 group-hover:text-navy-100")} />
                        {i.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3">
          <Link href="/" className="busy-mark flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-navy-100/75 transition hover:bg-white/[0.05] hover:text-white">
            <ExternalLink aria-hidden className="h-[18px] w-[18px] text-navy-100/50" /> View website
          </Link>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-navy-100 bg-white/85 backdrop-blur print:hidden">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Open menu"
                aria-expanded={open}
                aria-controls="dashboard-nav"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-navy-900 hover:bg-mist"
              >
                <Menu aria-hidden className="h-5 w-5" />
              </button>
              <Link href={home ?? "/"} className="font-display text-base font-bold text-navy-900">{area}</Link>
            </div>
            <p className="hidden font-display text-[15px] font-semibold text-slate-500 lg:block">{area} dashboard</p>
            {userMenu}
          </div>
        </header>
        <main id="main">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
