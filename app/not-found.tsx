import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <h1 className="text-3xl font-extrabold">Page not found</h1>
      <p className="max-w-md text-slate-600">The page you are looking for doesn&apos;t exist or has moved.</p>
      <div className="flex gap-3">
        <ButtonLink href="/">Go home</ButtonLink>
        <ButtonLink href="/courses" variant="outline">Explore courses</ButtonLink>
      </div>
    </main>
  );
}
