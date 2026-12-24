import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { RegistrationForm } from "@/components/features/auth/registration-form";
import { SelectedCourse } from "@/components/features/auth/selected-course";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { signUpYears } from "@/lib/current-year";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Register", path: "/register", noIndex: true });

export default async function RegisterPage() {
  const [categories, courses, { years, defaultYear }] = await Promise.all([listExamCategories(), listCourses(), signUpYears()]);
  return (
    <AuthCard wide title="Create your account" subtitle={<>Register in a minute. We&apos;ll verify your email with a <span className="whitespace-nowrap">6-digit</span> code, and you&apos;re logged in.</>}>
      <Suspense><SelectedCourse courses={courses.map(({ slug, title }) => ({ slug, title }))} /></Suspense>
      <RegistrationForm exams={categories.map((c) => ({ value: c.slug, label: c.name }))} years={years} defaultYear={defaultYear} />
    </AuthCard>
  );
}
