import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** A dashboard section's h2 with an optional link to the full list. */
export function SectionHead({ id, title, href, linkLabel }: { id: string; title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 id={id} className="font-display text-xl font-bold text-navy-900">{title}</h2>
      {href && linkLabel && (
        <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-gold-700 underline-offset-4 hover:underline">
          {linkLabel} <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
