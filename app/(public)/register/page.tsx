import { AuthCard } from "@/components/features/auth/auth-card";
import { RegistrationForm } from "@/components/features/auth/registration-form";
import { listExamCategories } from "@/lib/content/catalog";
import { currentYear } from "@/lib/current-year";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Register", path: "/register", noIndex: true });

export default async function RegisterPage() {
  const [categories, year] = await Promise.all([listExamCategories(), currentYear()]);
  return (
    <AuthCard wide title="Create your account" subtitle="Register in a minute. We'll verify your email with a 6-digit code.">
      <RegistrationForm exams={categories.map((c) => ({ value: c.slug, label: c.name }))} years={[0, 1, 2, 3].map((n) => year + n)} />
    </AuthCard>
  );
}
