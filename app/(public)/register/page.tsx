import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Register", path: "/register", noIndex: true });

export default function RegisterPage() {
  return (
    <Container className="flex min-h-[60vh] max-w-lg flex-col items-center justify-center py-16 text-center">
      <h1 className="text-3xl font-extrabold">Register with Aimers</h1>
      <p className="mt-4 text-slate-600">
        Online registration opens very soon. Send us an admission enquiry and our team will help you get started.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/contact">Send an admission enquiry</ButtonLink>
        <ButtonLink href="/courses" variant="outline">Explore courses</ButtonLink>
      </div>
    </Container>
  );
}
