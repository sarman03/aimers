import { PasswordForm } from "@/components/account/password-form";
import { StudentProfileForm } from "@/components/account/student-profile-form";
import { getStudentProfile } from "@/lib/account/student-profile";
import { todayInIndia } from "@/lib/auth/age";
import { QUALIFICATIONS, STREAM_OPTIONS } from "@/lib/auth/registration-schema";
import { requireRole } from "@/lib/auth/session";
import { listExamCategories } from "@/lib/content/catalog";
import { listEnrolChoices } from "@/lib/content/test-series";
import { formatDate } from "@/lib/format";
import { saveStudentProfileAction } from "./actions";

export const instant = false;

export default async function StudentSettingsPage() {
  const user = await requireRole(["student"], "/student/settings");
  const [profile, categories, choices] = await Promise.all([getStudentProfile(user.id), listExamCategories(), listEnrolChoices()]);
  // Keeps what they typed when this was a free text box, or a course no longer on the website.
  const courseTitles = [...new Set([...choices.map((c) => c.title), profile.coursePreference])].filter(Boolean);
  const year = Number(todayInIndia().slice(0, 4));
  const years = [...new Set([profile.targetYear, ...Array.from({ length: 6 }, (_, i) => year - 1 + i)])].filter((y) => y > 0).sort();
  return (
    <>
      <h1 className="text-3xl font-extrabold">Settings</h1>
      <p className="mt-2 text-slate-600">Your photo, contact details and password.</p>

      <section aria-labelledby="profile" className="mt-8">
        <h2 id="profile" className="mb-3 text-xl font-bold">Your details</h2>
        <StudentProfileForm
          action={saveStudentProfileAction}
          profile={profile}
          exams={categories.map((c) => ({ value: c.slug, label: c.name }))}
          qualifications={QUALIFICATIONS.map((q) => ({ value: q, label: q }))}
          streams={STREAM_OPTIONS}
          courses={courseTitles.map((t) => ({ value: t, label: t }))}
          years={years.map((y) => ({ value: String(y), label: String(y) }))}
        />
      </section>

      <section aria-labelledby="account" className="mt-10 max-w-3xl">
        <h2 id="account" className="text-xl font-bold">Account</h2>
        <p className="mt-1 text-sm text-slate-600">These decide how you log in and who confirms your account, so Aimers support changes them for you.</p>
        <dl className="mt-4 grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold text-navy-900">Email</dt><dd className="mt-1 text-slate-700">{profile.email}</dd></div>
          <div><dt className="font-semibold text-navy-900">Date of birth</dt><dd className="mt-1 text-slate-700">{profile.dateOfBirth ? formatDate(profile.dateOfBirth) : "Not given"}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="password" className="mt-10">
        <h2 id="password" className="mb-3 text-xl font-bold">Password</h2>
        <PasswordForm email={profile.email} />
      </section>
    </>
  );
}
