import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { LoginForm } from "@/components/features/auth/login-form";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Login", path: "/login", noIndex: true });

export default function LoginPage() {
  return (
    <AuthCard
      title="Login"
      subtitle={<>Enter your email and we&apos;ll send you a <span className="whitespace-nowrap">6-digit</span> code. No password needed.</>}
    >
      <Suspense fallback={<div className="h-40" />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
