export const ROLES = ["student", "teacher", "admin"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

const DASHBOARDS = { student: "/student", teacher: "/teacher", admin: "/admin" } as const satisfies Record<Role, string>;

export function dashboardPathFor(role: Role): (typeof DASHBOARDS)[Role] {
  return DASHBOARDS[role];
}

/** Accepts only same-site absolute paths ("/x"), so a ?next= value can never redirect off-site. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
