"use client";

import { TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { changePasswordAction } from "@/lib/auth/actions";

export function PasswordForm({ email }: { email: string }) {
  const { state, pending, fe, formProps } = useAdminAction(changePasswordAction, { resetOnSuccess: true });
  return (
    <form {...formProps} className="grid max-w-xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {/* For password managers: which account this password belongs to. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <TextField name="current" label="Current password" type="password" autoComplete="current-password" required error={fe.current} />
      <TextField name="password" label="New password" type="password" autoComplete="new-password" required error={fe.password} hint="At least 8 characters." />
      <TextField name="confirm" label="Type the new password again" type="password" autoComplete="new-password" required error={fe.confirm} />
      <div><SubmitButton pending={pending}>Change password</SubmitButton></div>
    </form>
  );
}
