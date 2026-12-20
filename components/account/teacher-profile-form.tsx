"use client";

import { TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";

type Values = Partial<Record<string, string | null>>;

/** The teacher's own profile. Saving sends the changes to the admin, who approves them. */
export function TeacherProfileForm({ action, values, hasProfile }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  values: Values;
  hasProfile: boolean;
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const v = (k: string) => values[k] ?? "";
  return (
    <form {...formProps} className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      <div className="sm:col-span-2">
        <ImageField name="photo" label="Photo" current={values.photo ?? null} error={fe.photo} hint={hasProfile ? "Shown on the website and in your account menu. Square photos look best." : "Shown in your account menu."} />
      </div>
      <TextField name="name" label="Full name" defaultValue={v("name")} required autoComplete="name" error={fe.name} />
      <TextField name="mobile" label="Phone (optional)" type="tel" defaultValue={v("mobile")} autoComplete="tel-national" error={fe.mobile} hint="Only the Aimers team sees this." />
      {hasProfile && (
        <>
          <TextField name="title" label="Title" defaultValue={v("title")} error={fe.title} hint="e.g. Senior Biology Faculty" />
          <TextField name="experience" label="Experience" defaultValue={v("experience")} error={fe.experience} hint="e.g. 8 years" />
          <TextField name="qualifications" label="Qualifications" defaultValue={v("qualifications")} error={fe.qualifications} />
          <TextField name="university" label="University" defaultValue={v("university")} error={fe.university} />
          <TextField className="sm:col-span-2" name="specialisation" label="Specialisation" defaultValue={v("specialisation")} error={fe.specialisation} />
          <TextArea className="sm:col-span-2" name="background" label="Background" defaultValue={v("background")} rows={2} error={fe.background} />
          <TextArea className="sm:col-span-2" name="bio" label="Biography" defaultValue={v("bio")} rows={6} error={fe.bio} />
        </>
      )}
      <div className="sm:col-span-2"><SubmitButton pending={pending}>Send for approval</SubmitButton></div>
    </form>
  );
}
