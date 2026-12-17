import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { Logo } from "./logo";
import { CopyrightYear } from "./copyright-year";
import { Container } from "@/components/ui/container";
import type { ExamCategorySummary } from "@/lib/content/types";
import type { SiteContentMap } from "@/lib/content/site-content";

type Props = {
  categories: ExamCategorySummary[];
  contact: SiteContentMap["contact"];
  social: SiteContentMap["social"];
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

export function Footer({ categories, contact, social }: Props) {
  const socials = (
    [
      ["Instagram", social.instagram],
      ["YouTube", social.youtube],
      ["Facebook", social.facebook],
      ["Telegram", social.telegram],
    ] as const
  ).filter(([, url]) => url);

  return (
    <footer data-surface="dark" className="bg-navy-950 text-navy-100">
      <Container className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo variant="light" size="lg" />
          <p className="mt-4 text-sm leading-relaxed text-navy-200">
            Online coaching for PAU CET, PPMET, university entrance and agriculture competitive examinations.
          </p>
          {socials.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-3 text-sm">
              {socials.map(([label, url]) => (
                <li key={label}>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="text-gold-300 hover:text-gold-100">{label}</a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Quick links</h2>
          <ul className="mt-3 text-sm sm:mt-4 sm:space-y-1">
            {QUICK_LINKS.map((l) => (
              <li key={l.href}><Link href={l.href} className="inline-flex min-h-10 items-center transition-colors hover:text-gold-300 sm:min-h-0 sm:py-0.5">{l.label}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Examinations</h2>
          <ul className="mt-3 text-sm sm:mt-4 sm:space-y-1">
            {categories.map((c) => (
              <li key={c.id}><Link href={`/exams/${c.slug}`} className="inline-flex min-h-10 items-center transition-colors hover:text-gold-300 sm:min-h-0 sm:py-0.5">{c.name}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Contact</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {contact.phone && (
              <li className="flex gap-2"><Phone className="h-4 w-4 shrink-0 text-gold-300" /><a href={`tel:${contact.phone.replace(/\s/g, "")}`}>{contact.phone}</a></li>
            )}
            {contact.email && (
              <li className="flex gap-2"><Mail className="h-4 w-4 shrink-0 text-gold-300" /><a href={`mailto:${contact.email}`}>{contact.email}</a></li>
            )}
            {contact.address && (
              <li className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-gold-300" /><span>{contact.address}</span></li>
            )}
            <li><Link href="/contact" className="font-semibold text-gold-300 hover:text-gold-100">Send an enquiry →</Link></li>
          </ul>
        </div>
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-3 py-6 text-xs text-navy-300 sm:flex-row sm:items-center sm:justify-between">
          <p>© <CopyrightYear /> Aimers by Armaan Sood. All rights reserved.</p>
          <ul className="flex flex-wrap gap-4">
            {LEGAL_LINKS.map((l) => (
              <li key={l.href}><Link href={l.href} className="inline-flex min-h-10 items-center transition-colors hover:text-gold-300 sm:min-h-0">{l.label}</Link></li>
            ))}
          </ul>
        </Container>
      </div>
    </footer>
  );
}
