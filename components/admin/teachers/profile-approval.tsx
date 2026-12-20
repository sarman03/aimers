"use client";

import { approveProfileChangeAction, declineProfileChangeAction } from "@/app/admin/teachers/actions";
import { TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { Button } from "@/components/ui/button";
import { useAdminAction } from "@/components/admin/use-admin-action";

/** Approve a teacher's profile changes, or decline them with a reason for the teacher. */
export function ProfileApprovalForms({ id, teacher, page }: { id: string; teacher: string; page: string }) {
  const approve = useAdminAction(approveProfileChangeAction);
  const decline = useAdminAction(declineProfileChangeAction);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <form {...approve.formProps} className="grid content-start gap-3 rounded-2xl border border-emerald-200 bg-white p-5">
        <FormAlert state={approve.state} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="page" value={page} />
        <p className="text-sm text-slate-700">Their profile, on the website and in their account, changes at once. {teacher} is emailed.</p>
        <div><Button type="submit" disabled={approve.pending}>{approve.pending ? "Approving…" : "Approve changes"}</Button></div>
      </form>
      <form {...decline.formProps} className="grid content-start gap-3 rounded-2xl border border-red-100 bg-white p-5">
        <FormAlert state={decline.state} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="page" value={page} />
        <TextField name="reason" label={`Reason (optional, emailed to ${teacher})`} error={decline.fe.reason} />
        <div>
          <button type="submit" disabled={decline.pending} className="inline-flex min-h-11 items-center rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
            {decline.pending ? "Declining…" : "Decline changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
