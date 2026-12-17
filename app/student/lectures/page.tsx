import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { LectureCard } from "@/components/lectures/lecture-card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { continueWatching, listLecturesForStudent } from "@/lib/lectures/access";
import { formatClock } from "@/lib/lectures/labels";

export const instant = false;

const fieldClass = "mt-1 h-11 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900";
const STATUSES = [
  { value: "unwatched", label: "Not started" },
  { value: "in_progress", label: "Started" },
  { value: "completed", label: "Watched" },
];
const NOTICES: Record<string, string> = {
  forbidden: "That lecture is for a batch you're not enrolled in, or your access has ended.",
  not_found: "That lecture is no longer available.",
};

export default async function StudentLecturesPage({ searchParams }: PageProps<"/student/lectures">) {
  const user = await requireRole(["student"], "/student/lectures");
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const filters = { course: s("course"), subject: s("subject"), q: s("q"), status: s("status") };
  const filtered = Object.values(filters).some(Boolean);
  const notice = s("notice") ? NOTICES[s("notice")!] : undefined;
  const now = new Date(requestNow());
  const [{ items, enrolled, options }, resume] = await Promise.all([
    listLecturesForStudent(user.id, filters, now),
    filtered ? Promise.resolve(null) : continueWatching(user.id, now),
  ]);

  const select = (name: string, label: string, all: string, opts: { value: string; label: string }[]) => (
    <div>
      <label htmlFor={`l-${name}`} className="text-[13px] font-semibold text-slate-600">{label}</label>
      <select id={`l-${name}`} name={name} defaultValue={s(name) ?? ""} className={fieldClass}>
        <option value="">{all}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );

  return (
    <>
      <h1 className="text-3xl font-extrabold">Recorded lectures</h1>
      <p className="mt-2 text-slate-600">Watch your batches&rsquo; lectures at your own pace. We remember where you stopped.</p>
      {notice && <p role="status" className="mt-6 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{notice}</p>}

      {resume?.progress && (
        <section aria-labelledby="resume" className="night mt-6 flex flex-col gap-4 rounded-[28px] p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="min-w-0">
            <h2 id="resume" className="text-sm font-semibold text-gold-200">Continue watching</h2>
            <p className="mt-1 font-display text-xl font-semibold [overflow-wrap:anywhere]">{resume.title}</p>
            <p className="mt-1 text-sm text-white/70">
              {[resume.subject, resume.chapter].filter(Boolean).join(" › ")}. Stopped at {formatClock(resume.progress.positionSec)}.
            </p>
          </div>
          <Link href={`/student/lectures/${resume.id}`} className={buttonClasses({ className: "shrink-0" })}>
            <PlayCircle className="h-4 w-4" aria-hidden /> Resume<span className="sr-only">: {resume.title}</span>
          </Link>
        </section>
      )}

      <form method="get" action="/student/lectures" role="search" aria-label="Filter lectures" className="mt-6 grid gap-3 rounded-2xl border border-navy-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto] lg:items-end">
        <div>
          <label htmlFor="l-q" className="text-[13px] font-semibold text-slate-600">Search</label>
          <input id="l-q" name="q" type="search" defaultValue={filters.q} placeholder="Title" className={fieldClass} />
        </div>
        {select("course", "Course", "All courses", options.courses)}
        {select("subject", "Subject", "All subjects", options.subjects)}
        {select("status", "Progress", "Any", STATUSES)}
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses({ variant: "secondary", className: "flex-1" })}>Apply</button>
          {filtered && <Link href="/student/lectures" className={buttonClasses({ variant: "ghost" })}>Clear</Link>}
        </div>
      </form>

      <div className="mt-6">
        {items.length === 0 ? (
          filtered ? (
            <EmptyState title="Nothing matches these filters" description="Try another subject, or clear the filters." />
          ) : enrolled ? (
            <EmptyState title="No recorded lectures yet" description="Your teachers will add recordings here. Live classes are on the Classes page." />
          ) : (
            <EmptyState title="No recorded lectures yet" description="Enrol in a course to watch its lectures." action={<ButtonLink href="/courses">Browse courses</ButtonLink>} />
          )
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((l) => <LectureCard key={l.id} l={l} />)}
          </ul>
        )}
      </div>
    </>
  );
}
