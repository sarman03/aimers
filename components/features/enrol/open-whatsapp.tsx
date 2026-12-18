"use client";

import { useEffect, useRef } from "react";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { buttonClasses } from "@/components/ui/button";

/** Records the request, then opens WhatsApp by itself. The button stays for browsers that block or close WhatsApp. */
export function OpenWhatsApp({ href, courseId, note }: { href: string; courseId: string; note: (courseId: string) => Promise<void> }) {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Never hold the student up: go after 2.5 s even if saving the request is slow or fails.
    const wait = new Promise<void>((resolve) => setTimeout(resolve, 2500));
    // replace(): the Back button then returns to the course, not to this page, which would open WhatsApp again.
    void Promise.race([note(courseId).catch(() => {}), wait]).then(() => window.location.replace(href));
  }, [href, courseId, note]);
  return (
    <div className="mt-6">
      <p role="status" className="text-sm text-slate-600">Opening WhatsApp with your message ready…</p>
      <a href={href} className={buttonClasses({ variant: "cta", size: "lg", className: "mt-3 w-full" })}>
        <WhatsAppIcon className="h-5 w-5" /> Continue on WhatsApp
      </a>
    </div>
  );
}
