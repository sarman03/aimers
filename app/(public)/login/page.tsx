import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { LoginForm } from "@/components/features/auth/login-form";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Login", path: "/login", noIndex: true });

export default function LoginPage() {
  return (
    <AuthCard
      title="Login"
      subtitle={<>Enter your email and password. We&apos;ll then email you a <span className="whitespace-nowrap">6-digit</span> code to finish.</>}
    >
      <Suspense fallback={<div className="h-40" />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
