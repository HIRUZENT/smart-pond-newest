import type { Prisma } from "@/generated/prisma/client";

type ReminderAssignment = {
  assignedToId: string | null;
  createdById: string | null;
};

/** Recipient for an ordinary reminder: assigned Pengelola first, creator as fallback. */
export async function createReminderRecipients(
  tx: Prisma.TransactionClient,
  eventId: string,
  rule: ReminderAssignment,
): Promise<string[]> {
  const candidateIds = [...new Set([rule.assignedToId, rule.createdById].filter((id): id is string => Boolean(id)))];
  if (!candidateIds.length) return [];

  const activeUsers = await tx.user.findMany({
    where: { id: { in: candidateIds }, isActive: true },
    select: { id: true },
  });
  const activeIds = new Set(activeUsers.map((user) => user.id));
  const recipientId = rule.assignedToId && activeIds.has(rule.assignedToId)
    ? rule.assignedToId
    : rule.createdById && activeIds.has(rule.createdById)
      ? rule.createdById
      : null;
  if (!recipientId) return [];

  const created = await tx.reminderRecipient.createMany({
    data: [{ eventId, userId: recipientId }],
    skipDuplicates: true,
  });
  return created.count > 0 ? [recipientId] : [];
}

/** Stock-low events must be delivered to every active Pengelola account. */
export async function createPengelolaBroadcastRecipients(
  tx: Prisma.TransactionClient,
  eventId: string,
): Promise<string[]> {
  const users = await tx.user.findMany({
    where: { role: "PENGELOLA", isActive: true },
    select: { id: true },
  });
  if (!users.length) return [];

  const created = await tx.reminderRecipient.createMany({
    data: users.map((user) => ({ eventId, userId: user.id })),
    skipDuplicates: true,
  });
  // Return all active Pengelola. Push may be retried independently; inbox rows
  // remain idempotent because of @@unique([eventId, userId]).
  return created.count > 0 ? users.map((user) => user.id) : [];
}
