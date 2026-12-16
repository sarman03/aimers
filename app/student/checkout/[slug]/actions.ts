"use server";

import { redirect } from "next/navigation";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { CheckoutError, completeCheckout, startCheckout } from "@/lib/payments/checkout";
import { getGateway } from "@/lib/payments/gateway";

export async function payNowAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const courseId = String(fd.get("courseId") ?? "");
  const batchId = String(fd.get("batchId") ?? "");
  const user = await requireRole(["student"], "/student");
  if (!batchId) return { error: "Please choose a batch.", fieldErrors: { batchId: "Please choose a batch" } };
  let enrolmentId: string;
  try {
    const order = await startCheckout(user, { courseId, batchId });
    if (order.free) {
      enrolmentId = order.enrolmentId!;
    } else {
      // Test mode: the mock gateway stands in for Razorpay Checkout and always succeeds.
      const result = await getGateway().simulatePayment!({ orderId: order.orderId, amount: order.amount });
      ({ enrolmentId } = await completeCheckout(user, result));
    }
  } catch (err) {
    if (err instanceof CheckoutError) return { error: err.message };
    throw err;
  }
  redirect(`/student/courses/${enrolmentId}?done=paid`);
}
