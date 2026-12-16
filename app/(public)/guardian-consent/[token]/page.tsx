import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AuthCard } from "@/components/features/auth/auth-card";
import { ConsentForm } from "@/components/features/auth/consent-form";
import { getConsentRequest } from "@/lib/auth/guardian-consent";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Guardian consent", path: "/guardian-consent", noIndex: true });

// Tokens are never known at build time; a placeholder lets the shared layout prerender. Real tokens render on request.
export async function generateStaticParams() {
  return [{ token: "__placeholder__" }];
}

async function Consent({ params }: { params: Promise<{ token: string }> }) {
  await connection(); // the token check must run per request, never at build time
  const { token } = await params;
  const req = await getConsentRequest(token);
  if (!req) {
    return (
      <AuthCard
        title="This link is no longer valid"
        subtitle="It may have expired or already been used. Ask your child to contact Aimers support for a new link."
      />
    );
  }
  return (
    <AuthCard
      title="Confirm your child's account"
      subtitle={`Dear ${req.guardianName}, ${req.studentName} has registered on Aimers and named you as their parent or guardian.`}
    >
      <div className="space-y-4 text-sm text-slate-700">
        <p>
          By confirming, you agree that {req.studentName} may use Aimers, including buying courses, and that we may process their details as
          described in our <Link href="/privacy" className="font-semibold text-gold-700 underline">Privacy Policy</Link>.
        </p>
        <ConsentForm token={token} />
      </div>
    </AuthCard>
  );
}

export default function GuardianConsentPage({ params }: PageProps<"/guardian-consent/[token]">) {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <Consent params={params} />
    </Suspense>
  );
}
