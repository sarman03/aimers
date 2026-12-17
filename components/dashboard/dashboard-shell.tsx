import { Suspense, type ReactNode } from "react";
import { DashboardFrame, type NavItem } from "./dashboard-frame";
import { UserMenu } from "./user-menu";

/** Server part of the dashboard chrome: the session-dependent pieces stream inside Suspense; the frame is a client component. */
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
      <Suspense fallback={<div className="h-64 animate-pulse rounded-[20px] bg-white" />}>{children}</Suspense>
    </DashboardFrame>
  );
}
