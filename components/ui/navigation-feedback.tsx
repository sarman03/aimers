"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** If a page never arrives (offline, cancelled), stop showing it as loading. */
const GIVE_UP_MS = 20_000;

/**
 * Instant feedback for every link and filter form on the site: the clicked item is marked `data-busy` (globals.css
 * shows a spinner), and a gold bar runs along the top until the new page is on screen. It listens on the document, so
 * new links get this without any extra work. Buttons that save something are handled by useAdminAction and Button.
 */
export function NavigationFeedback() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let marked: Element | null = null;
    const stop = () => {
      clearTimeout(timer);
      marked?.removeAttribute("data-busy");
      marked = null;
      setBusy(false);
    };
    const start = (el: Element | null) => {
      stop();
      el?.setAttribute("data-busy", "");
      marked = el;
      setBusy(true);
      timer = setTimeout(stop, GIVE_UP_MS);
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      // Other sites, files and downloads never show a new page here; the same page has nothing to load.
      if (url.origin !== location.origin || url.pathname.startsWith("/api/") || /\.\w+$/.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      start(a);
    };
    // Filter and search forms load a new page. Forms that save have no method, so they are left alone.
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target;
      if (form instanceof HTMLFormElement && (form.getAttribute("method") === "get" || form.getAttribute("role") === "search")) start(e.submitter);
    };
    const onPageShow = (e: PageTransitionEvent) => e.persisted && stop(); // came back with the browser's Back button
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("pageshow", onPageShow);
      stop(); // runs when the address changes, which is when the new page is on screen
    };
  }, [pathname, search]);

  return busy ? <div role="progressbar" aria-label="Loading page" className="nav-progress" /> : null;
}
