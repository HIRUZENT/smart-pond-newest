import type { Prisma } from "@/generated/prisma/client";
import { evaluateInventoryStockTransition } from "@/lib/reminder-condition-evaluator";

type InventoryLowItem = {
  id: string;
  name: string;
  unit: string;
  minimumStock: number;
};

export type InventoryLowAlertJob = {
  eventId: string;
  userIds: string[];
  reason: string;
};

/**
 * Evaluasi stok minimum hanya terhadap indikator persediaan yang sudah
 * dikonfigurasi di dalam grup trigger pengingat umum. Fungsi ini tidak lagi
 * membuat ReminderRule INVENTORY_LOW terpisah secara otomatis.
 *
 * Notifikasi hanya dibuat ketika stok berpindah dari kondisi di atas minimum
 * ke kondisi sama dengan/di bawah minimum. Pergerakan berikutnya selama stok
 * tetap rendah tidak mengirim notifikasi berulang.
 */
export async function createInventoryLowAlertOnCrossing(
  tx: Prisma.TransactionClient,
  input: {
    item: InventoryLowItem;
    beforeStock: number;
    afterStock: number;
    transitionId: string;
    actorId: string | null;
    previouslyLow?: boolean;
  },
): Promise<InventoryLowAlertJob[]> {
  const minimum = input.item.minimumStock;
  const crossedIntoLowStock = input.previouslyLow === undefined
    ? input.beforeStock > minimum && input.afterStock <= minimum
    : !input.previouslyLow && input.afterStock <= minimum;
  if (!crossedIntoLowStock) return [];

  const jobs = await evaluateInventoryStockTransition(tx, {
    item: input.item,
    afterStock: input.afterStock,
    transitionId: input.transitionId,
  });

  return jobs.flatMap((job) => job.eventId
    ? [{
        eventId: job.eventId,
        userIds: job.userIds,
        reason: job.reason ?? String(job.payload.body ?? ""),
      }]
    : []);
}
