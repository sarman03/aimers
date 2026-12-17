"use server";

import { refresh } from "next/cache";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { attendanceFormAction } from "@/lib/classes/attendance-form";

export async function saveAttendanceAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const user = await requireRole(["teacher"], "/teacher/classes");
  const state = await attendanceFormAction({ id: user.id, role: user.role }, fd);
  if (state.ok) refresh();
  return state;
}
