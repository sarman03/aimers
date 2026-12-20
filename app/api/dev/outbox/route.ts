import { connection, NextResponse, type NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { DevEmail } from "@/lib/db/models";
import { emailMode } from "@/lib/email/send";

/** Development/test only: the latest email sent to ?to= (with &code=1, the latest one holding a 6-digit code). Returns 404 whenever real SMTP is in use or in production. */
export async function GET(request: NextRequest) {
  await connection();
  let mode: "smtp" | "outbox";
  try {
    mode = emailMode();
  } catch {
    mode = "smtp";
  }
  if (mode !== "outbox") return NextResponse.json({ error: { code: "not_found", message: "Not found" } }, { status: 404 });
  const to = request.nextUrl.searchParams.get("to")?.trim().toLowerCase();
  if (!to) return NextResponse.json({ error: { code: "bad_request", message: "to is required" } }, { status: 422 });
  await connectDB();
  const email = await DevEmail.findOne({ to, ...(request.nextUrl.searchParams.get("code") === "1" ? { text: /\b\d{6}\b/ } : {}) }).sort({ createdAt: -1 }).lean();
  if (!email) return NextResponse.json({ error: { code: "not_found", message: "No email" } }, { status: 404 });
  return NextResponse.json({ subject: email.subject, text: email.text, sentAt: email.createdAt });
}
