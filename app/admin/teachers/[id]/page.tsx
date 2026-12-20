import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/admin/delete-button";
import { StatusPill } from "@/components/admin/table";
import { ActionButton } from "@/components/admin/students/action-button";
import { AssignmentForm } from "@/components/admin/teachers/assignment-form";
import { ProfileApprovalForms } from "@/components/admin/teachers/profile-approval";
import { TeacherForm } from "@/components/admin/teachers/teacher-form";
import { ProfileChanges } from "@/components/account/profile-changes";
import { pendingProfileChange } from "@/lib/account/teacher-profile";
import { formatDateTime } from "@/lib/format";
import { assignmentOptions, getTeacherPerson } from "@/lib/admin/teachers/teachers";
import { requireRole } from "@/lib/auth/session";
import { deleteTeacherProfileAction, removeAssignmentAction, resendTemporaryPasswordAction, setTeacherStatusAction } from "../actions";

export const instant = false;

export default async function TeacherPage({ params }: PageProps<"/admin/teachers/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/teachers/${id}`);
  const person = await getTeacherPerson(id);
  if (!person) notFound();
  const { profile, login: t } = person;
  const [options, pending] = t ? await Promise.all([assignmentOptions(), pendingProfileChange(t.id)]) : [[], null];
  const suspended = t?.status === "suspended";
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/admin/teachers" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Teachers</Link> / {person.name}
      </nav>
      <div className="mt-3 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-extrabold">{person.name}</h1>
          {profile && <StatusPill on={profile.isPublished} onLabel="On the website" offLabel="Hidden from website" />}
          {t ? <StatusPill on={!suspended} onLabel="Active login" offLabel="Login suspended" /> : <StatusPill on={false} offLabel="No login" />}
        </div>
        {t && <div className="flex flex-wrap items-start gap-2">
        {!suspended && <ActionButton
          action={resendTemporaryPasswordAction}
          fields={{ id: t.id }}
          confirmText={`Email ${t.name} a new temporary password? Their current password stops working and they are signed out.`}
        >
          Email a new temporary password
        </ActionButton>}
        <ActionButton
          action={setTeacherStatusAction}
          fields={{ id: t.id, status: suspended ? "active" : "suspended" }}
          tone={suspended ? "default" : "danger"}
          confirmText={suspended ? undefined : `Suspend ${t.name}'s login? They are signed out and can't log in until you reactivate it.`}
        >
          {suspended ? "Reactivate login" : "Suspend login"}
        </ActionButton>
        </div>}
      </div>
      {pending && t && (
        <section aria-labelledby="profile-changes" className="mb-8 max-w-3xl rounded-2xl border border-gold-300 bg-gold-50 p-5">
          <h2 id="profile-changes" className="text-xl font-bold">Profile changes waiting for your approval</h2>
          <p className="mt-1 text-sm text-slate-700">{t.name} sent these from their Settings page on {formatDateTime(pending.at.toISOString())}.</p>
          <div className="mt-4"><ProfileChanges changes={pending.changes} /></div>
          <div className="mt-4"><ProfileApprovalForms id={pending.id} teacher={t.name} page={`/admin/teachers/${id}`} /></div>
        </section>
      )}
      {/* Keyed on its values: after an approved change it starts again from the new ones. */}
      <TeacherForm key={JSON.stringify(person.profile)} initial={person} />

      {t && <section aria-labelledby="batches" className="mt-10 max-w-3xl">
        <h2 id="batches" className="text-xl font-bold">Batches and subjects</h2>
        <p className="mt-1 text-sm text-slate-600">The teacher sees these batches, their classes and (from later steps) their materials and tests.</p>
        {t.assignments.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">No batches assigned yet.</p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {t.assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-navy-100 bg-white p-4">
                <div>
                  <p className="font-semibold text-navy-900">{a.course} <span className="font-normal text-slate-600">· {a.batch}</span></p>
                  <p className="text-sm text-slate-600">{a.subjects.map((s) => s.name).join(", ")}</p>
                </div>
                <ActionButton action={removeAssignmentAction} fields={{ id: a.id }} tone="danger" confirmText={`Remove ${a.batch} from ${t.name}?`}>Remove</ActionButton>
              </li>
            ))}
          </ul>
        )}
        <h3 className="mt-6 text-base font-bold">Add or change a batch</h3>
        <p className="mt-1 text-sm text-slate-600">Choosing a batch they already have replaces its subjects.</p>
        <div className="mt-3"><AssignmentForm teacherId={t.id} options={options} /></div>
      </section>}

      {profile && (
        <div className="mt-10">
          <DeleteButton
            action={deleteTeacherProfileAction}
            id={profile.id}
            label="Delete profile"
            confirmText={`Delete "${person.name}" from the website? They will be removed from ${profile.courseCount} course${profile.courseCount === 1 ? "" : "s"}.${t ? " Their login stays; suspend it separately." : ""}`}
          />
        </div>
      )}
    </>
  );
}
