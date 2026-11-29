
import type { Prisma } from "@/generated/prisma/client";

type ReminderAssignment = {
  assignedToId: string | null;
  createdById: string | null;
};

/**
 * Membuat penerima notifikasi hanya untuk:
 * 1. Petugas yang ditugaskan.
 * 2. Pembuat aturan jika tidak ada petugas aktif.
 *
 * Tidak melakukan broadcast ke semua pengguna.
 */
export async function createReminderRecipients(
  tx: Prisma.TransactionClient,
  eventId: string,
  rule: ReminderAssignment
): Promise<string[]> {
  const candidateIds = [
    ...new Set(
      [rule.assignedToId, rule.createdById].filter(
        (id): id is string => Boolean(id)
      )
    ),
  ];

  if (!candidateIds.length) {
    return [];
  }

  const activeUsers = await tx.user.findMany({
    where: {
      id: {
        in: candidateIds,
      },
      isActive: true,
    },
    select: {
      id: true,
    },
  });

  const activeIds = new Set(
    activeUsers.map((user) => user.id)
  );

  const recipientId =
    (
      rule.assignedToId &&
      activeIds.has(rule.assignedToId)
    )
      ? rule.assignedToId
      : (
          rule.createdById &&
          activeIds.has(rule.createdById)
        )
        ? rule.createdById
        : null;

  if (!recipientId) {
    return [];
  }

  const created = await tx.reminderRecipient.createMany({
    data: [
      {
        eventId,
        userId: recipientId,
      },
    ],
    skipDuplicates: true,
  });

  // Hanya penerima baru yang akan menerima Web Push.
  return created.count > 0
    ? [recipientId]
    : [];
}
