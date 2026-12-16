import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Student Login", path: "/login", noIndex: true });

export default function LoginPage() {
  return (
    <Container className="flex min-h-[60vh] max-w-lg flex-col items-center justify-center py-16 text-center">
      <h1 className="text-3xl font-extrabold">Student Login</h1>
      <p className="mt-4 text-slate-600">
        Student accounts are opening very soon. In the meantime, our team is happy to help you with admissions on WhatsApp or through the contact form.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/contact">Contact us</ButtonLink>
        <ButtonLink href="/courses" variant="outline">Explore courses</ButtonLink>
      </div>
    </Container>
  );
}
