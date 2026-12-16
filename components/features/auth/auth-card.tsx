import type { ReactNode } from "react";
import { Container } from "@/components/ui/container";

export function AuthCard({ title, subtitle, children, wide = false }: { title: string; subtitle: ReactNode; children?: ReactNode; wide?: boolean }) {
  return (
    <section data-surface="dark" className="hero-backdrop py-12 sm:py-20">
      <Container className={wide ? "max-w-3xl" : "max-w-md"}>
        <div className="rounded-3xl bg-white p-6 shadow-2xl shadow-navy-950/30 motion-safe:animate-fade-up sm:p-10" data-surface="light">
          <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
          <p className="mt-2 text-slate-600">{subtitle}</p>
          {children && <div className="mt-8">{children}</div>}
        </div>
      </Container>
    </section>
  );
}
