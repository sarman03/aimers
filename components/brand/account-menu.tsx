"use client";

import { ChevronDown, LayoutDashboard, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { FormSpinner } from "@/components/ui/form-spinner";
import { signOut } from "@/lib/auth/actions";
import { cn } from "@/lib/utils";

export type AccountSummary = { name: string; email: string; roleLabel: string; image: string | null; dashboard: string; settings: string | null };

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}

export function Avatar({ name, image, className }: { name: string; image: string | null; className?: string }) {
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element -- small avatar from our own storage
    <img src={image} alt="" className={cn("h-9 w-9 shrink-0 rounded-full object-cover", className)} />
  ) : (
    <span aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-900 font-display text-sm font-bold text-gold-200", className)}>
      {initials(name)}
    </span>
  );
}

const item = "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-semibold text-navy-900 hover:bg-navy-50";

/**
 * The signed-in person's photo (or initials) and name, opening a menu with their dashboard, settings and Sign out.
 * `tone` follows the surface it sits on: the public header's dark top, or a light bar.
 */
export function AccountMenu({ account, tone = "light", showName = true }: { account: AccountSummary; tone?: "light" | "dark" | "header"; showName?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${account.name}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex min-h-11 items-center gap-2.5 rounded-full py-1 pl-1 pr-3 text-sm font-semibold transition-colors",
          tone === "dark" && "text-white hover:bg-white/[0.08]",
          tone === "light" && "text-navy-900 hover:bg-mist",
          tone === "header" && "text-white hover:bg-white/[0.08] group-data-[surface=light]/header:text-navy-900 group-data-[surface=light]/header:hover:bg-navy-50",
        )}
      >
        <Avatar name={account.name} image={account.image} />
        {showName && <span className="max-w-40 truncate">{account.name}</span>}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Account" className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-navy-100 bg-white p-2 text-navy-900 shadow-xl shadow-navy-950/15">
          <div className="flex items-center gap-3 border-b border-navy-100 px-3 pb-3 pt-2">
            <Avatar name={account.name} image={account.image} className="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{account.name}</p>
              <p className="truncate text-xs text-slate-600">{account.roleLabel} · {account.email}</p>
            </div>
          </div>
          <div className="grid gap-0.5 pt-2">
            <Link role="menuitem" href={account.dashboard} onClick={() => setOpen(false)} className={item}>
              <LayoutDashboard className="h-4 w-4" aria-hidden /> My dashboard
            </Link>
            {account.settings && (
              <Link role="menuitem" href={account.settings} onClick={() => setOpen(false)} className={item}>
                <Settings className="h-4 w-4" aria-hidden /> Settings
              </Link>
            )}
            <form action={signOut}>
              <button role="menuitem" type="submit" className={cn(item, "text-red-700 hover:bg-red-50")}>
                <FormSpinner /> <LogOut className="h-4 w-4" aria-hidden /> Sign out
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
