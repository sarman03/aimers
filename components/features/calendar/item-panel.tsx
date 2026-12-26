import type { ReactNode } from "react";
import { teacherCancelAction, teacherRescheduleAction } from "@/app/teacher/classes/actions";
import { ApprovalForms, CancelForm, RescheduleForm } from "@/components/admin/classes/change-forms";
import { ApprovalChip, AttendanceMarkChip, ClassStatus } from "@/components/features/classes/class-status";
import { JoinButton } from "@/components/features/classes/join-button";
import { ButtonLink } from "@/components/ui/button";
import { toDateTimeInput } from "@/lib/admin/dates";
import type { Role } from "@/lib/auth/roles";
import type { CalendarClass, CalendarPlan, CalendarTest } from "@/lib/calendar/items";
import { formatDateTime, formatDay, formatTime } from "@/lib/format";
import { testPaths } from "@/lib/exams/area";
import { PLAN_LABELS, planDays } from "@/lib/plan/labels";
import type { PlanRow } from "@/lib/plan/plan";
import { testWindow } from "./item";
import { PanelDialog } from "./panel-dialog";

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="mt-4 grid gap-3">
      {rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs font-semibold text-slate-600">{k}</dt><dd className="text-[15px] [overflow-wrap:anywhere]">{v}</dd></div>)}
    </dl>
  );
}

function Section({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="border-t border-navy-100 py-1">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{title}</summary>
      <div className="pb-4 pt-1">{children}</div>
    </details>
  );
}

function ClassPanel({ c, role, returnTo, serverNow }: { c: CalendarClass; role: Role; returnTo: string; serverNow: number }) {
  const cancelled = c.status === "cancelled";
  const over = c.status === "completed";
  const approved = c.approval === "approved";
  const waiting = c.approval === "pending";
  const canChange = !cancelled && !over && c.approval !== "declined" && (role === "admin" || c.mine);
  const started = c.status === "live" || over;
  const start = toDateTimeInput(new Date(c.startAt));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {approved || cancelled ? <ClassStatus status={c.status} /> : <ApprovalChip approval={c.approval} />}
        {c.myMark && <AttendanceMarkChip mark={c.myMark} />}
      </div>
      <Facts rows={[
        ["When", `${formatDay(c.startAt)}, ${formatTime(c.startAt)} to ${formatTime(c.endAt)}`],
        ["Repeats", c.series?.summary],
        ["Moved from", !cancelled && c.previousStartAt.map((d) => formatDateTime(d)).join(", then ")],
        ["Subject", [c.subject, c.chapter, c.topic].filter(Boolean).join(" › ")],
        ["Teacher", c.teacher || (role === "admin" && "Not set")],
        [c.batches.length === 1 ? "Batch" : "Batches", c.batches.join(", ")],
        ["Notes", c.notes && <span className="whitespace-pre-line">{c.notes}</span>],
        ["Why it was cancelled", cancelled && c.cancelReason],
        ["Why it wasn't approved", c.approval === "declined" && c.declineReason],
      ]} />
      <div className="mb-5 mt-5 flex flex-wrap gap-2">
        {approved && !cancelled && !over && (
          <JoinButton classId={c.id} title={c.title} opensAt={role === "student" ? c.opensAt : new Date(0).toISOString()} endAt={c.endAt} serverNow={serverNow} />
        )}
        {role === "student" && c.recordingId && <ButtonLink href={`/student/lectures/${c.recordingId}`} variant="outline">Watch recording</ButtonLink>}
        {role !== "student" && approved && !cancelled && started && (
          <ButtonLink href={`/${role}/classes/${c.id}/attendance`} variant="outline">{c.attendanceTaken ? "View attendance" : "Take attendance"}</ButtonLink>
        )}
        {role === "admin" && <ButtonLink href={`/admin/classes/${c.id}`} variant="outline">{cancelled ? "Open class page" : "Edit details"}</ButtonLink>}
      </div>
      {role === "admin" && waiting && !cancelled && (
        <Section title="Approve or decline" open><ApprovalForms id={c.id} teacher={c.teacher || "The teacher"} returnTo={returnTo} series={c.series} /></Section>
      )}
      {canChange && (
        <>
          <Section title={waiting ? "Change the time" : "Reschedule"}>
            {role === "admin"
              ? <RescheduleForm id={c.id} startInput={start} durationMin={c.durationMin} tellStudents={!waiting} returnTo={returnTo} series={c.series} />
              : <RescheduleForm id={c.id} startInput={start} durationMin={c.durationMin} action={teacherRescheduleAction} admin={false} tellStudents={!waiting} returnTo={returnTo} series={c.series} />}
          </Section>
          {/* An admin declines a waiting request instead of cancelling it. */}
          {!(role === "admin" && waiting) && (
            <Section title={waiting ? "Withdraw request" : "Cancel class"}>
              {role === "admin"
                ? <CancelForm id={c.id} title={c.title} returnTo={returnTo} series={c.series} />
                : <CancelForm id={c.id} title={c.title} action={teacherCancelAction} tellStudents={!waiting} returnTo={returnTo} series={c.series} />}
            </Section>
          )}
        </>
      )}
    </>
  );
}

function TestPanel({ t, role }: { t: CalendarTest; role: Role }) {
  return (
    <>
      <Facts rows={[
        ["Part of", t.area === "series" ? "Test series" : "Chapter tests"],
        ["Type", `${t.typeLabel}${t.status === "published" ? "" : t.status === "draft" ? ", draft: students can't see it" : ", closed"}`],
        ["When", testWindow(t)],
        ["Time allowed", `${t.durationMin} minutes`],
        [t.area === "series" ? "Test series" : t.batches.length === 1 ? "Batch" : "Batches", role !== "student" && t.batches.join(", ")],
        ["Free test", t.isFree && "Open to every student"],
      ]} />
      <div className="mt-5 flex flex-wrap gap-2">
        <ButtonLink href={`/${role}/tests/${t.id}`}>Open test</ButtonLink>
        {role === "student" && t.resultId && <ButtonLink href={`/student/attempts/${t.resultId}`} variant="outline">See your result</ButtonLink>}
        {role !== "student" && t.status !== "draft" && <ButtonLink href={`/${role}/tests/${t.id}/results`} variant="outline">Results</ButtonLink>}
      </div>
    </>
  );
}

function PlanPanel({ p, role }: { p: PlanRow; role: Role }) {
  const test = p.kind === "test";
  const { tests } = testPaths(role === "admin" ? "admin" : "teacher", p.test?.area ?? p.area);
  return (
    <>
      <Facts rows={[
        ["Study plan", test ? "Planned test" : PLAN_LABELS[p.kind]],
        ["When", `${planDays(p)} ${p.toDay.slice(0, 4)}`],
        ["Time", test && "To be announced"],
        ["Subject", p.subject],
        ["Chapter", p.unit !== p.title && p.unit],
        [test ? "Syllabus" : "Notes", p.syllabus && <span className="whitespace-pre-line">{p.syllabus}</span>],
        ["For", role !== "student" && p.batches.map((b) => b.label).join(", ")],
      ]} />
      {role !== "student" && p.canEdit && (
        <div className="mt-5 flex flex-wrap gap-2">
          {p.test ? <ButtonLink href={`${tests}/${p.test.id}`}>Open draft test</ButtonLink> : test && <ButtonLink href={`${tests}/new?plan=${p.id}`}>Make test</ButtonLink>}
          <ButtonLink href={`/${role}/study-plan/${p.id}`} variant="outline">Edit</ButtonLink>
        </div>
      )}
    </>
  );
}

export function ItemPanel({ item, role, closeHref, serverNow }: { item: CalendarClass | CalendarTest | CalendarPlan | null; role: Role; closeHref: string; serverNow: number }) {
  return (
    <PanelDialog key={item?.id ?? "gone"} title={item?.title ?? "Not found"} closeHref={closeHref}>
      {!item ? <p>This is no longer available. It may have been deleted or moved.</p>
        : item.kind === "class" ? <ClassPanel c={item} role={role} returnTo={closeHref} serverNow={serverNow} />
        : item.kind === "plan" ? <PlanPanel p={item.entry} role={role} />
        : <TestPanel t={item} role={role} />}
    </PanelDialog>
  );
}
