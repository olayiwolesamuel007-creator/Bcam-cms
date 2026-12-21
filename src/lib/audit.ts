import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

interface AuditInput {
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  meta?: Prisma.InputJsonValue;
}

/** Audit logging is best-effort and must never break the primary operation. */
export async function writeAuditLog(input: AuditInput) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        meta: input.meta,
      },
    });
  } catch (error) {
    console.error("[audit] Failed to write audit log", error);
  }
}
