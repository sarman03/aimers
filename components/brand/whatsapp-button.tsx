"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { X } from "lucide-react";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { ENQUIRY_PURPOSES, ENQUIRY_PURPOSE_LABELS, type EnquiryPurpose } from "@/lib/enquiries/purposes";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";

type Props = { number: string; messages: Record<EnquiryPurpose, string> };

export function WhatsAppButton({ number, messages }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div ref={ref} className="whatsapp-fab fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3 transition-[bottom] duration-200">
      <AnimatePresence>
      {open && (
        <m.div
          role="menu"
          aria-label="WhatsApp enquiry"
          className="w-64 origin-bottom-right overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-navy-100"
          initial={{ opacity: 0, scale: 0.95, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.12 } }}
        >
          <p className="bg-[#075E54] px-4 py-3 text-sm font-semibold text-white">How can we help you?</p>
          {ENQUIRY_PURPOSES.map((p) => (
            <a
              key={p}
              role="menuitem"
              href={buildWhatsAppLink(number, messages[p])}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center border-t border-navy-50 px-4 py-3 text-sm font-medium text-navy-900 transition-colors hover:bg-navy-50"
            >
              {ENQUIRY_PURPOSE_LABELS[p]}
            </a>
          ))}
        </m.div>
      )}
      </AnimatePresence>
      <button
        type="button"
        aria-label={open ? "Close WhatsApp menu" : "Chat on WhatsApp"}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-emerald-900/20 transition duration-200 hover:scale-105 active:scale-95"
      >
        {!open && <span aria-hidden className="absolute inset-0 rounded-full bg-[#25D366] motion-safe:animate-pulse-ring" />}
        {open ? <X className="relative h-6 w-6" /> : <WhatsAppIcon className="relative h-8 w-8" />}
      </button>
    </div>
  );
}
