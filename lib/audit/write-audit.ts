import mongoose from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { AuditLog } from "@/lib/db/models";

export type AuditEntry = {
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  meta?: Record<string, unknown>;
};

export async function writeAudit(e: AuditEntry): Promise<void> {
  await connectDB();
  await AuditLog.create({
    actor: e.actorId ? new mongoose.Types.ObjectId(e.actorId) : null,
    actorRole: e.actorRole,
    action: e.action,
    targetType: e.targetType,
    targetId: e.targetId,
    meta: e.meta ?? {},
  });
}
