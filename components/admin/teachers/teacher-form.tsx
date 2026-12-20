"use client";

import { saveTeacherAction } from "@/app/admin/teachers/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { TeacherPerson } from "@/lib/admin/teachers/teachers";

/** The public profile and the optional login in one form. */
export function TeacherForm({ initial }: { initial?: TeacherPerson }) {
  const { state, pending, fe, formProps } = useAdminAction(saveTeacherAction);
  const p = initial?.profile;
  const login = initial?.login;
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="empty:hidden sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="sm:col-span-2">
        <ImageField name="photo" label="Photo" current={p?.photo ?? null} error={fe.photo} hint="Square photos look best. JPG, PNG or WebP, up to 4 MB." />
      </div>
      <TextField name="name" label="Full name" defaultValue={initial?.name} required error={fe.name} />
      <TextField name="title" label="Title" defaultValue={p?.title} error={fe.title} hint="e.g. Senior Biology Faculty" />
      <TextField name="subjectsAtAimers" label="Subjects at Aimers" defaultValue={p?.subjectsAtAimers.join(", ")} error={fe.subjectsAtAimers} hint="Separate with commas." />
      <TextField name="experience" label="Experience" defaultValue={p?.experience} error={fe.experience} hint="e.g. 8 years" />
      <TextField name="qualifications" label="Qualifications" defaultValue={p?.qualifications} error={fe.qualifications} />
      <TextField name="university" label="University" defaultValue={p?.university} error={fe.university} />
      <TextField name="specialisation" label="Specialisation" defaultValue={p?.specialisation} error={fe.specialisation} />
      <TextField name="slug" label="Web address (slug)" defaultValue={p?.slug} error={fe.slug} hint="Leave blank to make one from the name." />
      <TextArea className="sm:col-span-2" name="background" label="Background" defaultValue={p?.background} rows={2} error={fe.background} />
      <TextArea className="sm:col-span-2" name="bio" label="Biography" defaultValue={p?.bio} rows={6} error={fe.bio} />
      <NumberField name="order" label="Display order" defaultValue={p?.order ?? 0} min={0} max={9999} error={fe.order} hint="Lower numbers come first on the website." />
      <div className="sm:pt-6"><CheckboxField name="isPublished" label="Show on the website" defaultChecked={p ? p.isPublished : !login} /></div>
      <div className="border-t border-navy-100 pt-4 sm:col-span-2">
        <TextField
          type="email"
          name="email"
          label={login ? "Login email" : "Login email (optional)"}
          defaultValue={login?.email}
          required={!!login}
          error={fe.email}
          hint={login ? "They log in with this email and their password." : "Add an email to let them log in to the teacher dashboard. We email them a temporary password; after logging in they choose their own."}
        />
      </div>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Create teacher"}</SubmitButton></div>
    </form>
  );
}
