import type { Prisma } from "@/generated/prisma/client";

export async function writeAudit(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: string,
  entityType: string,
  entityId?: string,
  beforeData?: Prisma.InputJsonValue,
  afterData?: Prisma.InputJsonValue
) {
  await tx.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      beforeData,
      afterData,
    },
  });
}
