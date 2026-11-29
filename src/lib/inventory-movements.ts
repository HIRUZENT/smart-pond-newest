import type { Prisma } from "@/generated/prisma/client";
import { getInventoryRangeStart } from "@/lib/inventory";

export type InventoryMovementDirectionFilter = "ALL" | "IN" | "OUT";
export type InventoryMovementRangeFilter =
  | "THIS_MONTH"
  | "LAST_30_DAYS"
  | "ALL_TIME";

export function buildInventoryMovementWhere({
  itemId,
  direction,
  range,
  search,
  now = new Date(),
}: {
  itemId: string;
  direction: InventoryMovementDirectionFilter;
  range: InventoryMovementRangeFilter;
  search: string;
  now?: Date;
}): Prisma.InventoryMovementWhereInput {
  const where: Prisma.InventoryMovementWhereInput = { itemId };
  if (direction !== "ALL") where.direction = direction;

  const start = getInventoryRangeStart(range, now);
  if (start) {
    where.occurredAt = { gte: start, lte: now };
  }

  if (search) {
    where.OR = [
      { note: { contains: search } },
      { activity: { is: { title: { contains: search } } } },
      { activity: { is: { pond: { name: { contains: search } } } } },
      { createdBy: { is: { name: { contains: search } } } },
      {
        feederExecution: {
          is: { deviceNameSnapshot: { contains: search } },
        },
      },
      {
        feederExecution: {
          is: { deviceCodeSnapshot: { contains: search } },
        },
      },
    ];
  }

  return where;
}
