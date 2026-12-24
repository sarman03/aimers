import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { RegistrationForm } from "@/components/features/auth/registration-form";
import { SelectedCourse } from "@/components/features/auth/selected-course";
import { JoinSteps } from "@/components/features/enrol/join-steps";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { signUpYears } from "@/lib/current-year";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Register", path: "/register", noIndex: true });

export default async function RegisterPage() {
  const [categories, allCourses, { years, defaultYear }] = await Promise.all([listExamCategories(), listCourses(), signUpYears()]);
  const courses = allCourses.map(({ slug, title }) => ({ slug, title }));
  return (
    <AuthCard wide title="Create your account" subtitle={<>Register in a minute. We&apos;ll verify your email with a <span className="whitespace-nowrap">6-digit</span> code, and you&apos;re logged in.</>}>
      <Suspense><SelectedCourse courses={courses} /></Suspense>
      <RegistrationForm exams={categories.map((c) => ({ value: c.slug, label: c.name }))} courses={courses} years={years} defaultYear={defaultYear} />
      <JoinSteps className="mt-8 border-t border-navy-100 pt-6" />
    </AuthCard>
  );
}
