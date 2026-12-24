import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { LoginForm } from "@/components/features/auth/login-form";
import { SelectedCourse } from "@/components/features/auth/selected-course";
import { JoinSteps } from "@/components/features/enrol/join-steps";
import { listCourses } from "@/lib/content/catalog";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Login", path: "/login", noIndex: true });

export default async function LoginPage() {
  const courses = (await listCourses()).map(({ slug, title }) => ({ slug, title }));
  return (
    <AuthCard
      title="Login"
      subtitle="Enter your email and password."
    >
      <Suspense><SelectedCourse courses={courses} /></Suspense>
      <Suspense fallback={<div className="h-40" />}>
        <LoginForm />
      </Suspense>
      <JoinSteps className="mt-8 border-t border-navy-100 pt-6" />
    </AuthCard>
  );
}
