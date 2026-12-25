import { testResultsExportResponse } from "@/lib/reports/export-route";

export async function GET(req: Request, ctx: RouteContext<"/teacher/test-series/tests/[id]/results/export">): Promise<Response> {
  return testResultsExportResponse(req, "teacher", (await ctx.params).id);
}
