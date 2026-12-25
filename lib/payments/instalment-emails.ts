import mongoose from "mongoose";
import { InstalmentPlan, Payment } from "@/lib/db/models";
import { enqueueEmails } from "@/lib/email/queue";
import { sendEmail } from "@/lib/email/send";
import { feeReminderEmail, instalmentReceivedEmail } from "@/lib/email/templates";
import { formatDate, formatINR } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";
import { listPlans, syncPlanAccess, type PlanView } from "./instalments";

const rupees = (paise: number) => formatINR(paise / 100);
const users = () => mongoose.connection.db!.collection("users");

/** The lines about what is still to pay, added to a payment email. */
export function planDetails(p: PlanView): [string, string | undefined][] {
  return [
    ["Total fee", rupees(p.total)],
    ["Paid so far", rupees(p.paid)],
    ["Still to pay", rupees(p.balance)],
    ["Next instalment", p.next ? `${rupees(p.next.left)}, due ${formatDate(p.next.dueOn)}` : undefined],
  ];
}

export async function sendInstalmentConfirmation(paymentId: string): Promise<void> {
  const payment = await Payment.findById(paymentId).lean();
  if (!payment?.plan) return;
  const [[plan], user] = await Promise.all([
    listPlans({ _id: payment.plan.toString() }),
    users().findOne({ _id: payment.student }, { projection: { name: 1, email: 1 } }),
  ]);
  if (!plan || !user?.email) return;
  await sendEmail({
    to: String(user.email),
    ...instalmentReceivedEmail({
      studentName: String(user.name ?? "Student"), amount: rupees(payment.amount), courses: plan.courses, receiptNo: payment.receiptNo ?? "",
      details: planDetails(plan), done: plan.balance === 0, link: absoluteUrl("/student/payments"),
    }),
  });
}

/**
 * The daily round: pauses access that is past its grace days, and emails each student once when an instalment is coming
 * up, once when it is late and once when access pauses.
 */
export async function runInstalments(now: Date): Promise<{ paused: number; notices: number }> {
  const open = await listPlans({ status: "active" }, now);
  let paused = 0, notices = 0;
  for (const p of open) {
    await syncPlanAccess(p.id, now); // also completes a plan whose last payment was saved but not finished off
    if (p.stage === "paused") paused++;
    if (!p.next || p.stage === "on_track" || p.stage === "paid") continue;
    const notice = `${p.next.dueOn}:${p.stage}`;
    // Claimed before sending, so overlapping runs never email twice.
    const claimed = await InstalmentPlan.updateOne({ _id: p.id, status: "active", lastNotice: { $ne: notice } }, { $set: { lastNotice: notice } });
    if (claimed.modifiedCount !== 1) continue;
    const user = await users().findOne({ _id: new mongoose.Types.ObjectId(p.studentId), status: { $ne: "suspended" } }, { projection: { name: 1, email: 1 } });
    if (!user?.email) continue;
    notices += await enqueueEmails([{
      kind: "fee_reminder",
      to: String(user.email),
      ref: `plan:${p.id}`,
      ...feeReminderEmail({
        studentName: String(user.name ?? "Student"), stage: p.stage, courses: p.courses, amount: rupees(p.next.left),
        dueOn: formatDate(p.next.dueOn), pausesOn: formatDate(p.next.pausesOn), link: absoluteUrl("/student/payments"),
      }),
    }]);
  }
  return { paused, notices };
}
