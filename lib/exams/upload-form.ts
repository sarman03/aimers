import { NextResponse } from "next/server";
import type { Actor } from "@/lib/admin/actor";
import { AdminRuleError, NotFoundError } from "@/lib/admin/errors";
import { getCurrentUser } from "@/lib/auth/session";
import { encodeTable } from "@/lib/questions/export";
import { ImportError, MAX_IMPORT_BYTES } from "@/lib/questions/import";
import { toWorkbook } from "@/lib/questions/xlsx";
import { testPaths } from "./area";
import { isPattern } from "./patterns";
import { commitTestUpload, previewTestUpload, type TestUploadPreview } from "./upload";
import { uploadTemplate } from "./upload-template";

export type TestUploadState = { error?: string; preview?: TestUploadPreview; /** The preview that couldn't be saved. */ failed?: string };

/* The bodies of the admin and teacher upload actions and template downloads: they differ only in who acts. */

export async function previewUploadForm(actor: Actor, fd: FormData): Promise<TestUploadState> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a .xlsx or .csv file." };
  if (file.size > MAX_IMPORT_BYTES) return { error: "Files must be 2 MB or smaller." };
  try {
    return { preview: await previewTestUpload(actor, file.name, new Uint8Array(await file.arrayBuffer()), fd.get("createMissing") === "on", String(fd.get("plan") ?? "") || undefined) };
  } catch (err) {
    if (err instanceof ImportError || err instanceof AdminRuleError || err instanceof NotFoundError) return { error: err.message };
    throw err;
  }
}

export async function commitUploadForm(actor: Actor, fd: FormData): Promise<{ state: TestUploadState } | { redirectTo: string }> {
  const batchId = String(fd.get("batchId") ?? "");
  try {
    const id = await commitTestUpload(actor, batchId);
    return { redirectTo: `${testPaths(actor.role === "admin" ? "admin" : "teacher", "series").tests}/${id}?done=test_uploaded` };
  } catch (err) {
    if (err instanceof ImportError) return { state: { error: err.message, failed: batchId } };
    throw err;
  }
}

/** GET …/upload/template[?format=csv][&pattern=ppmet] */
export async function uploadTemplateResponse(req: Request, role: "admin" | "teacher"): Promise<Response> {
  const url = new URL(req.url);
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`${testPaths(role, "series").tests}/upload`)}`, url.origin), 303);
  if (user.role !== role) return new Response("Forbidden", { status: 403 });
  const asked = url.searchParams.get("pattern");
  const pattern = isPattern(asked) ? asked : undefined;
  const sheets = await uploadTemplate({ id: user.id, role: user.role }, pattern);
  const table = encodeTable(sheets[0].rows.map((r) => r.map(String)), url.searchParams.get("format") === "csv" ? "csv" : "xlsx");
  const body = table.ext === "xlsx" ? toWorkbook(sheets) : table.body;
  return new Response(body as BodyInit, { headers: { "content-type": table.type, "content-disposition": `attachment; filename="aimers-${pattern ?? "test"}-template.${table.ext}"`, "cache-control": "no-store" } });
}
