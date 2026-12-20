import type { AccountSummary } from "@/components/brand/account-menu";
import { dashboardPathFor } from "./roles";
import type { SessionUser } from "./session";

const ROLE_LABELS = { student: "Student", teacher: "Teacher", admin: "Admin" } as const;
const SETTINGS = { student: "/student/settings", teacher: "/teacher/settings", admin: null } as const;

/** What the account menu shows for the signed-in person. */
export function accountSummary(user: SessionUser): AccountSummary {
  return { name: user.name, email: user.email, roleLabel: ROLE_LABELS[user.role], image: user.image, dashboard: dashboardPathFor(user.role), settings: SETTINGS[user.role] };
}
