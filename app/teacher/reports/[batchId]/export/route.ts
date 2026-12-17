import { batchExportResponse } from "@/lib/reports/export-route";

export async function GET(req: Request, ctx: RouteContext<"/teacher/reports/[batchId]/export">): Promise<Response> {
  return batchExportResponse(req, "teacher", (await ctx.params).batchId);
}
