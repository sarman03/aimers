import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { LoginForm } from "@/components/features/auth/login-form";
import { SelectedCourse, SelectedJoinSteps } from "@/components/features/auth/selected-course";
import { JoinSteps } from "@/components/features/enrol/join-steps";
import { listEnrolChoices } from "@/lib/content/test-series";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Login", path: "/login", noIndex: true });

const STEPS_CLASS = "mt-8 border-t border-navy-100 pt-6";

export default async function LoginPage() {
  const choices = await listEnrolChoices();
  return (
    <AuthCard
      title="Login"
      subtitle="Enter your email and password."
    >
      <Suspense><SelectedCourse choices={choices} /></Suspense>
      <Suspense fallback={<div className="h-40" />}>
        <LoginForm />
      </Suspense>
      <Suspense fallback={<JoinSteps className={STEPS_CLASS} />}><SelectedJoinSteps choices={choices} className={STEPS_CLASS} /></Suspense>
    </AuthCard>
  );
}
