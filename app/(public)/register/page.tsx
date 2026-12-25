import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { RegistrationForm } from "@/components/features/auth/registration-form";
import { SelectedCourse, SelectedJoinSteps } from "@/components/features/auth/selected-course";
import { JoinSteps } from "@/components/features/enrol/join-steps";
import { listExamCategories } from "@/lib/content/catalog";
import { listEnrolChoices } from "@/lib/content/test-series";
import { signUpYears } from "@/lib/current-year";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Register", path: "/register", noIndex: true });

const STEPS_CLASS = "mt-8 border-t border-navy-100 pt-6";

export default async function RegisterPage() {
  const [categories, choices, { years, defaultYear }] = await Promise.all([listExamCategories(), listEnrolChoices(), signUpYears()]);
  return (
    <AuthCard wide title="Create your account" subtitle={<>Register in a minute. We&apos;ll verify your email with a <span className="whitespace-nowrap">6-digit</span> code, and you&apos;re logged in.</>}>
      <Suspense><SelectedCourse choices={choices} /></Suspense>
      <RegistrationForm exams={categories.map((c) => ({ value: c.slug, label: c.name }))} choices={choices} years={years} defaultYear={defaultYear} />
      <Suspense fallback={<JoinSteps className={STEPS_CLASS} />}><SelectedJoinSteps choices={choices} className={STEPS_CLASS} /></Suspense>
    </AuthCard>
  );
}
