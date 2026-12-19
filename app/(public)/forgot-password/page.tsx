import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { ForgotPasswordForm } from "@/components/features/auth/forgot-password-form";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Set your password", path: "/forgot-password", noIndex: true });

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Set your password"
      subtitle={<>Enter your email and we&apos;ll send you a <span className="whitespace-nowrap">6-digit</span> code to choose a new password.</>}
    >
      <Suspense fallback={<div className="h-40" />}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthCard>
  );
}
