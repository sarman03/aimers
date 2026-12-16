import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { LoginForm } from "@/components/features/auth/login-form";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Student Login", path: "/login", noIndex: true });

export default function LoginPage() {
  return (
    <AuthCard title="Student Login" subtitle="Enter your email and we'll send you a 6-digit code. No password needed.">
      <Suspense fallback={<div className="h-40" />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
