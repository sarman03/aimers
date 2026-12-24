import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { LoginForm } from "@/components/features/auth/login-form";
import { SelectedCourse } from "@/components/features/auth/selected-course";
import { listCourses } from "@/lib/content/catalog";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Login", path: "/login", noIndex: true });

export default async function LoginPage() {
  const courses = await listCourses();
  return (
    <AuthCard
      title="Login"
      subtitle="Enter your email and password."
    >
      <Suspense><SelectedCourse courses={courses.map(({ slug, title }) => ({ slug, title }))} /></Suspense>
      <Suspense fallback={<div className="h-40" />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
