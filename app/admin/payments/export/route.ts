import { exportPaymentsCsv } from "@/lib/admin/payments/payments";
import { parsePaymentStatus } from "@/lib/admin/payments/status";
import { getCurrentUser } from "@/lib/auth/session";
import { todayInIndia } from "@/lib/auth/age";

export async function GET(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const csv = await exportPaymentsCsv({ status: parsePaymentStatus(url.searchParams.get("status")), q: url.searchParams.get("q") ?? "" });
  return new Response(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="aimers-payments-${todayInIndia()}.csv"`,
      "cache-control": "no-store",
    },
  });
}
