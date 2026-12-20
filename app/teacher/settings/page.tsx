import { Clock } from "lucide-react";
import { PasswordForm } from "@/components/account/password-form";
import { ProfileChanges } from "@/components/account/profile-changes";
import { TeacherProfileForm } from "@/components/account/teacher-profile-form";
import { ActionButton } from "@/components/admin/students/action-button";
import { getTeacherSettings } from "@/lib/account/teacher-profile";
import { requireRole } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { requestProfileChangeAction, withdrawProfileChangeAction } from "./actions";

export const instant = false;

export default async function TeacherSettingsPage() {
  const user = await requireRole(["teacher"], "/teacher/settings");
  const s = await getTeacherSettings(user.id);
  // The form starts from the changes still waiting, so sending again keeps them.
  const values = { ...s.values, ...Object.fromEntries((s.pending?.changes ?? []).map((c) => [c.field, c.after])) };
  return (
    <>
      <h1 className="text-3xl font-extrabold">Settings</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Your photo and the details on your profile. The admin approves changes before they show anywhere. Your password changes straight away.
      </p>

      {s.pending && (
        <section aria-labelledby="waiting" className="mt-6 max-w-3xl rounded-2xl border border-gold-300 bg-gold-50 p-5">
          <h2 id="waiting" className="flex items-center gap-2 text-lg font-bold text-navy-900"><Clock className="h-5 w-5 text-gold-700" aria-hidden /> Waiting for the admin</h2>
          <p className="mt-1 text-sm text-slate-700">Sent {formatDateTime(s.pending.at.toISOString())}. Your profile changes once these are approved.</p>
          <div className="mt-4"><ProfileChanges changes={s.pending.changes} /></div>
          <div className="mt-4">
            <ActionButton action={withdrawProfileChangeAction} fields={{}} tone="danger" confirmText="Withdraw these changes? Your profile stays as it is.">Withdraw changes</ActionButton>
          </div>
        </section>
      )}
      {!s.pending && s.lastDecision?.status === "declined" && (
        <p role="status" className="mt-6 max-w-3xl rounded-xl bg-red-50 p-4 text-sm text-red-800">
          Your last changes weren&rsquo;t approved{s.lastDecision.reason ? `: ${s.lastDecision.reason}` : "."}
        </p>
      )}

      <section aria-labelledby="profile" className="mt-8">
        <h2 id="profile" className="mb-3 text-xl font-bold">Your profile</h2>
        <TeacherProfileForm action={requestProfileChangeAction} values={values} hasProfile={s.hasProfile} />
      </section>

      <section aria-labelledby="password" className="mt-10">
        <h2 id="password" className="mb-3 text-xl font-bold">Password</h2>
        <PasswordForm email={user.email} />
      </section>
    </>
  );
}
