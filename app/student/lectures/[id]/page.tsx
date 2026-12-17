import Link from "next/link";
import { redirect } from "next/navigation";
import { LectureCard } from "@/components/lectures/lecture-card";
import { VideoPlayer } from "@/components/lectures/video-player";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { formatDate } from "@/lib/format";
import { canWatch, lectureForStudent } from "@/lib/lectures/access";
import { formatDuration } from "@/lib/lectures/labels";

export const instant = false;

const crumb = "font-semibold text-navy-800 underline-offset-4 hover:underline";

export default async function LecturePage({ params }: PageProps<"/student/lectures/[id]">) {
  const { id } = await params;
  const user = await requireRole(["student"], `/student/lectures/${id}`);
  const now = new Date(requestNow());
  const view = await lectureForStudent(user.id, id, now);
  if (!view) {
    const d = await canWatch(user, id, now);
    redirect(`/student/lectures?notice=${d.ok ? "not_found" : d.reason}`);
  }
  const { lecture: l, more } = view;
  const resumeAt = l.progress && !l.progress.completed ? l.progress.positionSec : 0;
  const facts = [
    [l.subject, l.chapter].filter(Boolean).join(" › "),
    formatDuration(l.durationSec),
    l.classDate ? `Class of ${formatDate(l.classDate)}` : `Added ${formatDate(l.createdAt)}`,
  ].filter(Boolean);
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600 [overflow-wrap:anywhere]">
        <Link href="/student/lectures" className={crumb}>Recorded lectures</Link> / {l.title}
      </nav>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <VideoPlayer lectureId={l.id} title={l.title} startAt={resumeAt} track watermark={user.email} />
          <h1 className="mt-6 text-2xl font-extrabold sm:text-3xl [overflow-wrap:anywhere]">{l.title}</h1>
          <p className="mt-2 text-sm text-slate-600">{facts.join(". ")}.</p>
          {l.progress?.completed && <p className="mt-2 text-sm font-semibold text-emerald-700">You&rsquo;ve watched this lecture.</p>}
          {l.description && <p className="mt-4 max-w-prose whitespace-pre-line text-slate-700">{l.description}</p>}
        </div>
        {more.length > 0 && (
          <aside aria-labelledby="more">
            <h2 id="more" className="mb-3 text-lg font-bold">More in {l.subject}</h2>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              {more.map((m) => <LectureCard key={m.id} l={m} headingLevel={3} />)}
            </ul>
          </aside>
        )}
      </div>
    </>
  );
}
