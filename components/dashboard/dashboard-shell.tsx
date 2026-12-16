import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/container";
import { UserMenu } from "./user-menu";

export function DashboardShell({ area, nav, children }: { area: string; nav?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-navy-50/60 print:bg-white">
      <header className="sticky top-0 z-40 border-b print:hidden border-navy-100 bg-white/95 backdrop-blur">
        <Container className="flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="hidden rounded-full bg-navy-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-navy-700 sm:inline">
              {area}
            </span>
          </div>
          <Suspense fallback={<span className="h-10 w-24" />}>
            <UserMenu />
          </Suspense>
        </Container>
      </header>
      {nav && (
        <div className="border-b border-navy-100 bg-white print:hidden">
          <Container className="py-2">
            <Suspense fallback={<div className="h-11" />}>{nav}</Suspense>
          </Container>
        </div>
      )}
      <main id="main">
        <Container className="py-8 sm:py-12">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-white" />}>{children}</Suspense>
        </Container>
      </main>
    </div>
  );
}
