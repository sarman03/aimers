import { planTemplateResponse } from "@/lib/plan/form-action";

export function GET(req: Request): Promise<Response> {
  return planTemplateResponse(req, "teacher");
}
