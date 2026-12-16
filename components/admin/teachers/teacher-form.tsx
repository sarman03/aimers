"use client";

import { saveTeacherAction } from "@/app/admin/teachers/actions";
import { SelectField, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { TeacherRow } from "@/lib/admin/teachers/teachers";

export function TeacherForm({ initial, faculty }: { initial?: TeacherRow; faculty: { value: string; label: string }[] }) {
  const { state, pending, fe, formProps } = useAdminAction(saveTeacherAction);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField name="name" label="Name" defaultValue={initial?.name} required error={fe.name} />
      <TextField type="email" name="email" label="Login email" defaultValue={initial?.email} required error={fe.email} hint="They log in with a code sent to this email." />
      <div className="sm:col-span-2">
        <SelectField
          name="facultyId"
          label="Faculty profile (optional)"
          options={faculty}
          defaultValue={initial?.faculty?.id ?? ""}
          placeholder="Not linked"
          error={fe.facultyId}
          hint="Linking shows this teacher's classes under their public profile name."
        />
      </div>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Create teacher login"}</SubmitButton></div>
    </form>
  );
}
