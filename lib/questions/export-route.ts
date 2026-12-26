import { NextResponse } from "next/server";
import type { Role } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { todayInIndia } from "@/lib/auth/age";
import { encodeTable, exportTable } from "./export";
import { readQuestionFilters } from "./filters";
import { questionTemplate } from "./template";
import { toWorkbook } from "./xlsx";

/** GET …/questions/export?format=csv|xlsx[&template=1][&filters]: the list as filtered, in the import format. */
export async function questionExportResponse(req: Request, role: Role): Promise<Response> {
  const url = new URL(req.url);
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/${role}/questions`)}`, url.origin), 303);
  if (user.role !== role) return new Response("Forbidden", { status: 403 });
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const template = url.searchParams.get("template") === "1";
  const actor = { id: user.id, role: user.role };
  const sheets = template ? await questionTemplate(actor) : null;
  const table = sheets ? sheets[0].rows.map((r) => r.map(String)) : await exportTable(actor, readQuestionFilters(url.searchParams));
  const { body: plain, type, ext } = encodeTable(table, format);
  // Only Excel can hold the sheets that explain the columns and list the chapters.
  const body = sheets && ext === "xlsx" ? toWorkbook(sheets) : plain;
  const name = template ? `aimers-questions-template.${ext}` : `aimers-questions-${todayInIndia()}.${ext}`;
  return new Response(body as BodyInit, { headers: { "content-type": type, "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
}
