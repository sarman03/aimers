import { BookOpen, Users } from "lucide-react";
import Link from "next/link";
import { ScheduleEditor } from "@/components/exams/schedule-editor";
import { MAX_SCHEDULE_PAGES } from "@/lib/admin/catalog/series-schedule";
import { scheduleAction } from "../test-series/actions";
import { SyllabusForm } from "@/components/teacher/syllabus-form";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { teacherCourses } from "@/lib/teaching/my-courses";

export const instant = false;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export default async function TeacherCoursesPage() {
  const user = await requireRole(["teacher"], "/teacher/courses");
  const { courses, subjects } = await teacherCourses(user.id);
  return (
    <>
      <h1 className="text-3xl font-extrabold">My courses</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        The courses, batches and subjects you teach. You run the chapters and topics of your subjects, and their syllabus on each course page.
      </p>

      {courses.length === 0 ? (
        <div className="mt-8"><EmptyState title="No courses yet" description="The admin assigns your batches and subjects. Once they have, they show here." /></div>
      ) : (
        <>
          <section aria-labelledby="subjects" className="mt-8">
            <h2 id="subjects" className="text-xl font-bold">Your subjects</h2>
            <p className="mt-1 text-sm text-slate-600">Chapters and topics are shared by every course that teaches the subject. Questions, lectures and materials are filed under them.</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((s) => (
                <li key={s.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-navy-100 bg-white p-5">
                  <div>
                    <p className="text-lg font-bold text-navy-900">{s.name}</p>
                    <p className="mt-1 text-sm text-slate-600">{plural(s.chapters, "chapter")} · {plural(s.topics, "topic")}</p>
                  </div>
                  <Link href={`/teacher/courses/subjects/${s.id}`} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-navy-200 px-4 text-sm font-semibold text-navy-900 hover:bg-navy-50">
                    Chapters and topics<span className="sr-only"> of {s.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {courses.map((c) => (
            <section key={c.id} aria-labelledby={`course-${c.id}`} className="mt-10 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 id={`course-${c.id}`} className="flex items-center gap-2 text-xl font-bold"><BookOpen className="h-5 w-5 text-gold-600" aria-hidden /> {c.title}</h2>
                {c.isPublic
                  ? <Link href={`/courses/${c.slug}`} className="text-sm font-semibold text-navy-800 underline-offset-4 hover:underline">See the course page</Link>
                  : <span className="text-sm text-slate-600">Not on the website yet</span>}
              </div>
              <ul className="mt-4 grid gap-3">
                {c.batches.map((b) => (
                  <li key={b.id} className="rounded-xl bg-navy-50/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-navy-900">{b.name}</p>
                      <p className="flex items-center gap-1.5 text-sm text-slate-600"><Users className="h-4 w-4" aria-hidden /> {plural(b.students, "active student")}</p>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">From {formatDate(b.startDate.toISOString())}{b.endDate && ` to ${formatDate(b.endDate.toISOString())}`}</p>
                    <p className="mt-2 flex flex-wrap gap-2">
                      {b.subjects.map((s) => (
                        <Link key={s.id} href={`/teacher/courses/subjects/${s.id}`} className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-navy-900 ring-1 ring-navy-100 hover:bg-navy-50">{s.name}</Link>
                      ))}
                    </p>
                  </li>
                ))}
              </ul>
              {c.syllabus.length === 0 ? (
                <p className="mt-5 text-sm text-slate-600">None of your subjects are on this course&rsquo;s subject list, so there is no syllabus for you to write here. The admin sets the list.</p>
              ) : (
                <details className="mt-5 rounded-xl border border-navy-100 p-4" open={c.syllabus.every((s) => s.items.length === 0)}>
                  <summary className="min-h-11 cursor-pointer content-center font-semibold text-navy-900">
                    Syllabus: {c.syllabus.map((s) => `${s.name} (${s.items.length > 0 ? plural(s.items.length, "topic") : "empty"})`).join(", ")}
                  </summary>
                  <div className="mt-3"><SyllabusForm courseId={c.id} courseTitle={c.title} subjects={c.syllabus} /></div>
                </details>
              )}
              <details className="mt-3 rounded-xl border border-navy-100 p-4">
                <summary className="min-h-11 cursor-pointer content-center font-semibold text-navy-900">Schedule on the course page ({c.schedule.isPublic ? "shown" : "hidden"})</summary>
                <div className="mt-3"><ScheduleEditor kind="course" action={scheduleAction} id={c.id} title={c.title} images={c.schedule.images} isPublic={c.schedule.isPublic} max={MAX_SCHEDULE_PAGES} /></div>
              </details>
            </section>
          ))}
        </>
      )}
    </>
  );
}
