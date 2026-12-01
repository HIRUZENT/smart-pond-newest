import type { Prisma } from "@/generated/prisma/client";
import { createPengelolaBroadcastRecipients } from "@/lib/reminder-notifications";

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
 * Create one alert only when stock crosses from above the minimum to at/below
 * the minimum. Further movements while stock remains low do not spam users.
 * A later restock above the threshold followed by another downward crossing
 * creates a new event because the movement id is part of the event key.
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
): Promise<InventoryLowAlertJob | null> {
  const minimum = input.item.minimumStock;
  const crossedIntoLowStock = input.previouslyLow === undefined
    ? input.beforeStock > minimum && input.afterStock <= minimum
    : !input.previouslyLow && input.afterStock <= minimum;
  if (!crossedIntoLowStock) return null;

  let rule = await tx.reminderRule.findFirst({
    where: { triggerType: "INVENTORY_LOW", triggerItemId: input.item.id, isActive: true },
    orderBy: { createdAt: "asc" },
  });
  if (!rule) {
    rule = await tx.reminderRule.create({
      data: {
        name: `Stok Minimum: ${input.item.name}`,
        triggerType: "INVENTORY_LOW",
        triggerItemId: input.item.id,
        actionMode: "MANUAL",
        instruction: `Stok ${input.item.name} telah mencapai atau berada di bawah batas minimum. Lakukan pemeriksaan dan pengadaan barang.`,
        createdById: input.actorId,
      },
    });
  }

  const reason = `Stok ${input.item.name} tersisa ${input.afterStock} ${input.item.unit}, mencapai atau berada di bawah batas minimum ${minimum} ${input.item.unit}.`;
  const event = await tx.reminderEvent.upsert({
    where: { eventKey: `INVENTORY_LOW:${input.item.id}:${input.transitionId}` },
    create: {
      eventKey: `INVENTORY_LOW:${input.item.id}:${input.transitionId}`,
      ruleId: rule.id,
      triggerType: "INVENTORY_LOW",
      triggerItemId: input.item.id,
      triggerItemNameSnapshot: input.item.name,
      inventoryStockSnapshot: input.afterStock,
      inventoryMinimumSnapshot: minimum,
      inventoryUnitSnapshot: input.item.unit,
      actionModeSnapshot: "MANUAL",
      instructionSnapshot: rule.instruction,
      reason,
      occurredAt: new Date(),
    },
    update: {},
  });

  const userIds = await createPengelolaBroadcastRecipients(tx, event.id);
  return { eventId: event.id, userIds, reason: event.reason };
}
