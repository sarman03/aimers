import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, default: null },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, index: true },
    targetType: { type: String, required: true },
    targetId: { type: String, required: true, index: true },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type AuditLogDoc = InferSchemaType<typeof schema>;
export const AuditLog: Model<AuditLogDoc> = (models.AuditLog as Model<AuditLogDoc>) ?? model<AuditLogDoc>("AuditLog", schema);
