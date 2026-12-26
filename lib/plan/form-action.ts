import { NextResponse } from "next/server";
import type { Actor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { getCurrentUser } from "@/lib/auth/session";
import { encodeTable } from "@/lib/questions/export";
import { ImportError, MAX_IMPORT_BYTES } from "@/lib/questions/import";
import { toWorkbook } from "@/lib/questions/xlsx";
import { commitPlan, planTemplate, previewPlan, type PlanPreview } from "./import";
import { deletePlanItem, savePlanItem } from "./plan";
import { planItemSchema } from "./schema";

export type PlanUploadState = { error?: string; preview?: PlanPreview; /** The preview that couldn't be saved. */ failed?: string };

/* The bodies of the admin and teacher actions: they differ only in who acts and where the pages live. */

const home = (actor: Actor) => `/${actor.role === "admin" ? "admin" : "teacher"}/study-plan`;

export async function savePlanForm(actor: Actor, fd: FormData): Promise<{ state: AdminFormState } | { redirectTo: string }> {
  const id = String(fd.get("id") ?? "") || undefined;
  const parsed = planItemSchema.safeParse(formValues(fd, ["batches"]));
  if (!parsed.success) return { state: invalid(parsed.error) };
  try {
    await savePlanItem(actor, parsed.data, id);
  } catch (err) {
    return { state: toFormError(err) };
  }
  return { redirectTo: `${home(actor)}?month=${parsed.data.fromDay.slice(0, 7)}&done=${id ? "saved" : "created"}` };
}

export async function deletePlanForm(actor: Actor, fd: FormData): Promise<{ state: AdminFormState } | { redirectTo: string }> {
  try {
    await deletePlanItem(actor, String(fd.get("id")));
  } catch (err) {
    return { state: toFormError(err) };
  }
  return { redirectTo: `${home(actor)}?done=deleted` };
}

export async function previewPlanForm(actor: Actor, fd: FormData): Promise<PlanUploadState> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a .xlsx or .csv file." };
  if (file.size > MAX_IMPORT_BYTES) return { error: "Files must be 2 MB or smaller." };
  try {
    return { preview: await previewPlan(actor, file.name, new Uint8Array(await file.arrayBuffer())) };
  } catch (err) {
    if (err instanceof ImportError) return { error: err.message };
    throw err;
  }
}

export async function commitPlanForm(actor: Actor, fd: FormData): Promise<{ state: PlanUploadState } | { redirectTo: string }> {
  const batchId = String(fd.get("batchId") ?? "");
  try {
    const { added, month } = await commitPlan(actor, batchId);
    return { redirectTo: `${home(actor)}?month=${month}&done=plan_uploaded&n=${added}` };
  } catch (err) {
    if (err instanceof ImportError) return { state: { error: err.message, failed: batchId } };
    throw err;
  }
}

/** GET …/study-plan/upload/template[?format=csv] */
export async function planTemplateResponse(req: Request, role: "admin" | "teacher"): Promise<Response> {
  const url = new URL(req.url);
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/${role}/study-plan/upload`)}`, url.origin), 303);
  if (user.role !== role) return new Response("Forbidden", { status: 403 });
  const sheets = await planTemplate({ id: user.id, role: user.role });
  const table = encodeTable(sheets[0].rows.map((r) => r.map(String)), url.searchParams.get("format") === "csv" ? "csv" : "xlsx");
  const body = table.ext === "xlsx" ? toWorkbook(sheets) : table.body;
  return new Response(body as BodyInit, { headers: { "content-type": table.type, "content-disposition": `attachment; filename="aimers-study-plan-template.${table.ext}"`, "cache-control": "no-store" } });
}
