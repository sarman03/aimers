import Link from "next/link";
import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import { Logo } from "./logo";
import { CopyrightYear } from "./copyright-year";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { ExamCategorySummary } from "@/lib/content/types";
import type { SiteContentMap } from "@/lib/content/site-content";

type Props = {
  categories: ExamCategorySummary[];
  contact: SiteContentMap["contact"];
  social: SiteContentMap["social"];
  /** The Results page is linked only once it has something on it. */
  hasReviews: boolean;
};

const QUICK_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/courses", label: "All Courses" },
  { href: "/free-resources", label: "Free Resources" },
  { href: "/about#faculty", label: "Our Faculty" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact Us" },
];

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/refund-policy", label: "Refund Policy" },
];

export function Footer({ categories, contact, social, hasReviews }: Props) {
  const socials = (
    [
      ["Instagram", social.instagram],
      ["YouTube", social.youtube],
      ["Facebook", social.facebook],
      ["Telegram", social.telegram],
    ] as const
  ).filter(([, url]) => url);

  const linkClass = "inline-flex min-h-10 items-center text-navy-100/75 transition-colors hover:text-gold-200 sm:min-h-0 sm:py-1";
  return (
    <footer data-surface="dark" className="site-footer night grain relative overflow-hidden text-navy-100">
      <Container className="relative">
        <div className="flex flex-col gap-6 border-b border-white/10 py-12 sm:flex-row sm:items-center sm:justify-between sm:py-14">
          <p className="max-w-xl font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
            Ready to start preparing? Pick your exam and see the courses.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/courses" variant="cta" size="lg">Explore Courses</ButtonLink>
            <ButtonLink href="/contact" variant="glass" size="lg">Talk to us</ButtonLink>
          </div>
        </div>
        <div className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.8fr_1.1fr_1.5fr]">
          <div>
            <Logo variant="light" size="lg" />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-navy-100/70">
              Online coaching for PAU CET, BSET, PPMET and nursing entrance examinations.
            </p>
            {socials.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-2 text-sm">
                {socials.map(([label, url]) => (
                  <li key={label}>
                    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 rounded-full bg-white/[0.06] px-3.5 text-white ring-1 ring-inset ring-white/10 transition hover:bg-white/[0.12]">
                      {label} <ArrowUpRight aria-hidden className="h-3.5 w-3.5 text-gold-200" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-white">Quick links</h2>
            <ul className="mt-3 text-[15px]">
              {[...QUICK_LINKS.slice(0, 2), ...(hasReviews ? [{ href: "/results", label: "Student Results" }] : []), ...QUICK_LINKS.slice(2)].map((l) => (
                <li key={l.href}><Link href={l.href} className={linkClass}>{l.label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-white">Examinations</h2>
            <ul className="mt-3 text-[15px]">
              {categories.map((c) => (
                <li key={c.id}><Link href={`/exams/${c.slug}`} className={linkClass}>{c.name}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-white">Contact</h2>
            <ul className="mt-4 space-y-3 text-[15px]">
              {contact.phone && (
                <li className="flex gap-2.5"><Phone aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-gold-200" /><a className="hover:text-gold-200" href={`tel:${contact.phone.replace(/\s/g, "")}`}>{contact.phone}</a></li>
              )}
              {contact.email && (
                <li className="flex gap-2.5"><Mail aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-gold-200" /><a className="min-w-0 break-words hover:text-gold-200" href={`mailto:${contact.email}`}>{contact.email}</a></li>
              )}
              {contact.address && (
                <li className="flex gap-2.5"><MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-gold-200" /><span>{contact.address}</span></li>
              )}
              <li><Link href="/contact" className="inline-flex min-h-10 items-center font-semibold text-gold-200 hover:text-white">Send an enquiry</Link></li>
            </ul>
          </div>
        </div>
      </Container>
      <div className="relative border-t border-white/10">
        <Container className="flex flex-col gap-3 py-6 text-[13px] text-navy-100/60 sm:flex-row sm:items-center sm:justify-between">
          <p>© <CopyrightYear /> Aimers by Armaan Sood. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-5">
            {LEGAL_LINKS.map((l) => (
              <li key={l.href}><Link href={l.href} className="inline-flex min-h-10 items-center transition-colors hover:text-gold-200 sm:min-h-0">{l.label}</Link></li>
            ))}
          </ul>
        </Container>
      </div>
    </footer>
  );
}
