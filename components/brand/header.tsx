"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, m, useMotionValueEvent, useScroll } from "motion/react";
import { Menu, X } from "lucide-react";
import { Logo } from "./logo";
import { Container } from "@/components/ui/container";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/courses", label: "Courses" },
  { href: "/test-series", label: "Test Series" },
  { href: "/study-material", label: "Study Material" },
  { href: "/free-resources", label: "Free Resources" },
  { href: "/contact", label: "Contact Us" },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Every public page opens on a dark section, so at the top the header is part of it (night background, light logo).
 * Once the page scrolls it becomes a frosted white bar. On phones the menu slides in from the right.
 * `account` and `mobileAccount` come from the server: the signed-in person's menu, or Login and Register.
 */
export function Header({ account, mobileAccount }: { account: ReactNode; mobileAccount: ReactNode }) {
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
    <>
      <header
        data-surface={light ? "light" : "dark"}
        className={cn(
          "group/header sticky top-0 z-40 transition-[background-color,box-shadow,border-color] duration-300",
          light ? "border-b border-navy-100/70 bg-white/85 shadow-[0_8px_30px_-12px_rgb(11_31_58/0.18)] backdrop-blur-xl" : "border-b border-white/[0.06] bg-night",
        )}
      >
        <Container className="flex h-16 items-center justify-between gap-4 lg:h-[4.5rem]">
          <Logo variant={light ? "dark" : "light"} />
          <nav aria-label="Main" className="hidden items-center lg:flex xl:gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "whitespace-nowrap rounded-full px-2 py-2 text-[13px] font-medium xl:px-3.5 xl:text-[15px] transition-colors",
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
          <div className="hidden min-h-11 items-center gap-2 lg:flex">{account}</div>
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
      </header>

      {/* Outside the header on purpose: once scrolled its backdrop blur would make "fixed" mean "inside the header", which squashed the menu. */}
      <AnimatePresence>
        {open && (
          <>
            <m.div
              key="scrim"
              aria-hidden
              className="fixed inset-0 z-50 bg-night/60 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.2 } }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              onClick={close}
            />
            <m.div
              key="panel"
              id="mobile-nav"
              onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) close(); }}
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
              <div className="border-t border-white/10 p-5">{mobileAccount}</div>
            </m.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
