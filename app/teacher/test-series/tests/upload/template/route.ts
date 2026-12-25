import { uploadTemplateResponse } from "@/lib/exams/upload-form";

export function GET(req: Request): Promise<Response> {
  return uploadTemplateResponse(req, "teacher");
}
