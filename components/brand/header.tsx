"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, m, useMotionValueEvent, useScroll } from "motion/react";
import { Menu, X } from "lucide-react";
import { Logo } from "./logo";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/courses", label: "Courses" },
  { href: "/test-series", label: "Test Series" },
  { href: "/study-material", label: "Study Material" },
  { href: "/contact", label: "Contact Us" },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Every public page opens on a dark section, so at the top the header is part of it (night background, light logo).
 * Once the page scrolls it becomes a frosted white bar. On phones the menu slides in from the right.
 */
export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 24));
  const close = () => setOpen(false);
  const light = scrolled;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <header
      data-surface={light ? "light" : "dark"}
      className={cn(
        "sticky top-0 z-40 transition-[background-color,box-shadow,border-color] duration-300",
        light ? "border-b border-navy-100/70 bg-white/85 shadow-[0_8px_30px_-12px_rgb(11_31_58/0.18)] backdrop-blur-xl" : "border-b border-white/[0.06] bg-night",
      )}
    >
      <Container className="flex h-16 items-center justify-between gap-4 lg:h-[4.5rem]">
        <Logo variant={light ? "dark" : "light"} />
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-full px-3.5 py-2 text-[15px] font-medium transition-colors",
                  light
                    ? active ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-navy-50 hover:text-navy-900"
                    : active ? "bg-white/[0.12] text-white" : "text-navy-100/80 hover:bg-white/[0.07] hover:text-white",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/login"
            className={cn("rounded-full px-4 py-2 text-[15px] font-semibold transition-colors", light ? "text-navy-900 hover:bg-navy-50" : "text-white hover:bg-white/[0.08]")}
          >
            Login
          </Link>
          <ButtonLink href="/register" variant="cta" size="sm" className="whitespace-nowrap">Register Now</ButtonLink>
        </div>
        <button
          type="button"
          className={cn("inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors lg:hidden", light ? "text-navy-900 hover:bg-navy-50" : "text-white hover:bg-white/10")}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen(true)}
        >
          <Menu className="h-6 w-6" />
        </button>
      </Container>

      <AnimatePresence>
        {open && (
          <>
            <m.div
              key="scrim"
              aria-hidden
              className="fixed inset-0 z-40 bg-night/60 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.2 } }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              onClick={close}
            />
            <m.div
              key="panel"
              id="mobile-nav"
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              data-surface="dark"
              className="night fixed inset-y-0 right-0 z-50 flex w-[min(22rem,88vw)] flex-col text-white shadow-2xl lg:hidden"
              initial={{ x: "100%" }}
              animate={{ x: 0, transition: { duration: 0.32, ease: EASE } }}
              exit={{ x: "100%", transition: { duration: 0.2, ease: EASE } }}
            >
              <div className="flex h-16 items-center justify-between px-5">
                <Logo variant="light" />
                <button type="button" onClick={close} aria-label="Close menu" className="inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10">
                  <X className="h-6 w-6" />
                </button>
              </div>
              <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
                {NAV_ITEMS.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={close}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-13 items-center rounded-xl px-4 font-display text-xl font-semibold transition-colors",
                        active ? "bg-white/[0.1] text-gold-200" : "text-white hover:bg-white/[0.06]",
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
              <div className="grid grid-cols-2 gap-3 border-t border-white/10 p-5">
                <ButtonLink href="/login" variant="glass" onClick={close}>Login</ButtonLink>
                <ButtonLink href="/register" variant="cta" onClick={close}>Register Now</ButtonLink>
              </div>
            </m.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
