import type { Prisma } from "@/generated/prisma/client";

const REMINDER_NOTIFICATION_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const INITIAL_NOTIFICATION_TIME = new Date(0);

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
  ruleId: string,
  rule: ReminderAssignment,
): Promise<string[]> {
  if (rule.assignedToId) {
    const assignee = await tx.user.findFirst({
      where: { id: rule.assignedToId, isActive: true },
      select: { id: true },
    });
    if (!assignee) return [];
    return createCooldownLimitedRecipients(tx, eventId, ruleId, [assignee.id]);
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

  return createCooldownLimitedRecipients(
    tx,
    eventId,
    ruleId,
    candidateUsers.map((user) => user.id),
  );
}

async function createCooldownLimitedRecipients(
  tx: Prisma.TransactionClient,
  eventId: string,
  ruleId: string,
  userIds: string[],
): Promise<string[]> {
  const existingRecipients = await tx.reminderRecipient.findMany({
    where: { eventId, userId: { in: userIds } },
    select: { userId: true },
  });
  const existingUserIds = new Set(existingRecipients.map((recipient) => recipient.userId));
  const candidates = [...new Set(userIds)]
    .filter((userId) => !existingUserIds.has(userId))
    .sort();
  if (!candidates.length) return [];

  await tx.reminderNotificationCooldown.createMany({
    data: candidates.map((userId) => ({
      ruleId,
      userId,
      lastNotifiedAt: INITIAL_NOTIFICATION_TIME,
    })),
    skipDuplicates: true,
  });

  const now = new Date();
  const cutoff = new Date(now.getTime() - REMINDER_NOTIFICATION_COOLDOWN_MS);
  const allowedUserIds: string[] = [];
  for (const userId of candidates) {
    const claimed = await tx.reminderNotificationCooldown.updateMany({
      where: {
        ruleId,
        userId,
        lastNotifiedAt: { lte: cutoff },
      },
      data: { lastNotifiedAt: now },
    });
    if (claimed.count === 1) allowedUserIds.push(userId);
  }
  if (!allowedUserIds.length) return [];

  const created = await tx.reminderRecipient.createMany({
    data: allowedUserIds.map((userId) => ({ eventId, userId })),
    skipDuplicates: true,
  });
  return created.count > 0 ? allowedUserIds : [];
}

/** Stock-low events must be delivered to every active Pengelola account. */
export async function createPengelolaBroadcastRecipients(
  tx: Prisma.TransactionClient,
  eventId: string,
  ruleId?: string,
): Promise<string[]> {
  const users = await tx.user.findMany({
    where: { role: "PENGELOLA", isActive: true },
    select: { id: true },
  });
  if (!users.length) return [];

  if (ruleId) {
    return createCooldownLimitedRecipients(
      tx,
      eventId,
      ruleId,
      users.map((user) => user.id),
    );
  }

  const created = await tx.reminderRecipient.createMany({
    data: users.map((user) => ({ eventId, userId: user.id })),
    skipDuplicates: true,
  });
  return created.count > 0 ? users.map((user) => user.id) : [];
}
