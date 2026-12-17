import { batchExportResponse } from "@/lib/reports/export-route";

export async function GET(req: Request, ctx: RouteContext<"/admin/reports/[batchId]/export">): Promise<Response> {
  return batchExportResponse(req, "admin", (await ctx.params).batchId);
}
