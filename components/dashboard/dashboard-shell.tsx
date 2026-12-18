import { Suspense, type ReactNode } from "react";
import { DashboardFrame, type NavItem } from "./dashboard-frame";
import { UserMenu } from "./user-menu";

/**
 * Server part of the dashboard chrome; the frame is a client component. The page itself is deliberately not wrapped in
 * Suspense: with a fallback here, a menu click made just after a page load (before the streamed page was revealed)
 * changed the URL but left the old page on screen.
 */
export function DashboardShell({ area, items, children }: { area: string; items: NavItem[]; children: ReactNode }) {
  return (
    <DashboardFrame
      area={area}
      items={items}
      userMenu={
        <Suspense fallback={<span className="h-11 w-32" />}>
          <UserMenu />
        </Suspense>
      }
    >
      {children}
    </DashboardFrame>
  );
}
