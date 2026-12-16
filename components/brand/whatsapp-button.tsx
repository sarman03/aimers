"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { ENQUIRY_PURPOSES, ENQUIRY_PURPOSE_LABELS, type EnquiryPurpose } from "@/lib/enquiries/purposes";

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
    <div ref={ref} className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div role="menu" aria-label="WhatsApp enquiry" className="w-64 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-navy-100">
          <p className="bg-[#075E54] px-4 py-3 text-sm font-semibold text-white">How can we help you?</p>
          {ENQUIRY_PURPOSES.map((p) => (
            <a
              key={p}
              role="menuitem"
              href={buildWhatsAppLink(number, messages[p])}
              target="_blank"
              rel="noopener noreferrer"
              className="block border-t border-navy-50 px-4 py-3 text-sm font-medium text-navy-900 hover:bg-navy-50"
            >
              {ENQUIRY_PURPOSE_LABELS[p]}
            </a>
          ))}
        </div>
      )}
      <button
        type="button"
        aria-label={open ? "Close WhatsApp menu" : "Chat on WhatsApp"}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-7 w-7" />}
      </button>
    </div>
  );
}
