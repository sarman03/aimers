import mongoose from "mongoose";
import type { EmailKind } from "@/lib/db/models";
import { siteContact } from "./contact";
import type { Template } from "./layout";
import { enqueueEmails } from "./queue";

/** Where team alerts go: the contact email set under Admin > Website, or every active admin if it is empty. */
export async function teamInbox(): Promise<string[]> {
  const { email } = await siteContact();
  if (email.includes("@")) return [email];
  const admins = await mongoose.connection.db!.collection("users")
    .find({ role: "admin", status: { $ne: "suspended" } }, { projection: { email: 1 } })
    .toArray();
  return admins.map((a) => String(a.email ?? "")).filter(Boolean);
}

/** Queues an alert for the team. A problem here is logged and never stops what the visitor was doing. */
export async function alertTeam(kind: EmailKind, template: Template): Promise<void> {
  try {
    await enqueueEmails((await teamInbox()).map((to) => ({ kind, to, ...template })));
  } catch (err) {
    console.error(`[email] ${kind} alert could not be queued`, err);
  }
}
