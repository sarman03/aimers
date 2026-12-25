"use client";

import { grantEnrolmentAction } from "@/app/admin/students/actions";
import { CourseAccessField } from "@/components/admin/course-access-field";
import { DateField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AccessOption } from "@/lib/admin/catalog/access";

export function GrantForm({ studentId, options }: { studentId: string; options: AccessOption[] }) {
  const { state, pending, fe, formProps } = useAdminAction(grantEnrolmentAction, { resetOnSuccess: true });
  return (
    <form {...formProps} className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-[16rem_auto] sm:items-end sm:justify-start">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      <input type="hidden" name="studentId" value={studentId} />
      <div className="sm:col-span-2"><CourseAccessField options={options} error={fe.batchIds} /></div>
      <DateField name="validUntil" label="Access until (optional)" error={fe.validUntil} hint="Leave blank for access until the exam. A test series is then for life." />
      <div className="sm:pb-6"><SubmitButton pending={pending}>Grant access</SubmitButton></div>
    </form>
  );
}
