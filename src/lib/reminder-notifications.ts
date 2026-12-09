import type { Prisma } from "@/generated/prisma/client";

type ReminderAssignment = {
  assignedToId: string | null;
  createdById: string | null;
  actionMode: "MANUAL" | "AUTOMATIC" | "BOTH";
};

/**
 * Manual reminders without a named assignee are visible to every active
 * Pengelola. The creator is also included when the creator is an Admin.
 * Automatic reminders are sent to their creator; legacy explicit assignees
 * continue to receive their own notifications.
 */
export async function createReminderRecipients(
  tx: Prisma.TransactionClient,
  eventId: string,
  rule: ReminderAssignment,
): Promise<string[]> {
  if (rule.assignedToId) {
    const assignee = await tx.user.findFirst({
      where: { id: rule.assignedToId, isActive: true },
      select: { id: true },
    });
    if (!assignee) return [];
    const created = await tx.reminderRecipient.createMany({
      data: [{ eventId, userId: assignee.id }],
      skipDuplicates: true,
    });
    return created.count > 0 ? [assignee.id] : [];
  }

  const candidateUsers = await tx.user.findMany({
    where: {
      isActive: true,
      OR: [
        ...(rule.actionMode === "MANUAL" || rule.actionMode === "BOTH"
          ? [{ role: "PENGELOLA" as const }]
          : []),
        ...(rule.createdById ? [{ id: rule.createdById }] : []),
      ],
    },
    select: { id: true },
  });
  if (!candidateUsers.length) return [];

  const created = await tx.reminderRecipient.createMany({
    data: candidateUsers.map((user) => ({ eventId, userId: user.id })),
    skipDuplicates: true,
  });
  return created.count > 0 ? candidateUsers.map((user) => user.id) : [];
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
