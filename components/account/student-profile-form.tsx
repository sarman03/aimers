"use client";

import { SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { StudentProfile } from "@/lib/account/student-profile";

type Option = { value: string; label: string };

export function StudentProfileForm({ action, profile, exams, qualifications, streams, courses, years }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  profile: StudentProfile;
  exams: Option[];
  qualifications: Option[];
  streams: Option[];
  courses: Option[];
  years: Option[];
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  return (
    <form {...formProps} className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      <div className="sm:col-span-2">
        <ImageField name="photo" label="Your photo" current={profile.image} error={fe.photo} hint="Shown in your account menu. JPG, PNG or WebP, up to 4 MB." />
      </div>
      <TextField name="name" label="Full name" defaultValue={profile.name} required autoComplete="name" error={fe.name} />
      <TextField name="mobile" label="Mobile number" type="tel" defaultValue={profile.mobile} required autoComplete="tel-national" error={fe.mobile} />
      <TextArea className="sm:col-span-2" name="address" label="Address (optional)" defaultValue={profile.address} rows={2} error={fe.address} hint="House, street and area." />
      <TextField name="city" label="City" defaultValue={profile.city} required autoComplete="address-level2" error={fe.city} />
      <TextField name="state" label="State" defaultValue={profile.state} required autoComplete="address-level1" error={fe.state} />
      <TextField name="pincode" label="PIN code (optional)" defaultValue={profile.pincode} autoComplete="postal-code" error={fe.pincode} />
      <SelectField name="qualification" label="Current qualification" options={qualifications} defaultValue={profile.qualification} required error={fe.qualification} />
      <SelectField name="stream" label="Stream" options={streams} defaultValue={profile.stream} clearable error={fe.stream} />
      <SelectField name="targetExam" label="Target exam" options={exams} defaultValue={profile.targetExam} required placeholder="Choose an exam" error={fe.targetExam} />
      <SelectField name="targetYear" label="Target year" options={years} defaultValue={String(profile.targetYear || "")} required placeholder="Choose a year" error={fe.targetYear} />
      <SelectField name="coursePreference" label="Course or test series you are interested in" options={courses} defaultValue={profile.coursePreference} clearable placeholder="Not sure yet" error={fe.coursePreference} />
      <div className="sm:col-span-2"><SubmitButton pending={pending}>Save changes</SubmitButton></div>
    </form>
  );
}
