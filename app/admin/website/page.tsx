import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { SITE_SECTIONS } from "@/lib/admin/content/site-sections";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

const LISTS = [
  { href: "/admin/website/faqs", label: "FAQs", description: "Questions and answers on the FAQ page." },
  { href: "/admin/website/free-resources", label: "Free resources", description: "YouTube videos, demo lectures, sample tests, notes and articles." },
  { href: "/admin/website/testimonials", label: "Testimonials", description: "Student ranks and messages, shown once the student agrees." },
];

function Card({ href, label, description }: { href: string; label: string; description: string }) {
  return (
    <li className="relative rounded-2xl border border-navy-100 bg-white p-5 transition hover:border-gold-300 hover:shadow-md">
      <h3 className="font-bold">
        <Link href={href} className="after:absolute after:inset-0">{label}</Link>
      </h3>
      <p className="mt-1 text-sm text-slate-600">{description}</p>
      <ArrowRight className="mt-3 h-4 w-4 text-gold-700" aria-hidden />
    </li>
  );
}

export default async function WebsiteHubPage() {
  await requireRole(["admin"], "/admin/website");
  return (
    <>
      <PageHeader title="Website" description="Text, contact details and lists shown on the public website." />
      <h2 className="text-lg font-bold">Page sections</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SITE_SECTIONS.map((s) => <Card key={s.key} href={`/admin/website/sections/${s.key}`} label={s.label} description={s.description} />)}
      </ul>
      <h2 className="mt-10 text-lg font-bold">Lists</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LISTS.map((l) => <Card key={l.href} {...l} />)}
      </ul>
    </>
  );
}
