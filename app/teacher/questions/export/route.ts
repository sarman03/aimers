import { questionExportResponse } from "@/lib/questions/export-route";

export function GET(req: Request): Promise<Response> {
  return questionExportResponse(req, "teacher");
}
