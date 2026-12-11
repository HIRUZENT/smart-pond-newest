import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import ActivitiesWorkspace, {
  type ReminderContext,
} from "@/components/modules/activities-workspace";

type NewActivityPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function decimalToString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

export default async function NewActivityPage({
  searchParams,
}: NewActivityPageProps) {
  const params = await searchParams;
  const pondIdParam = firstParam(params.pondId);
  const reminderEventId = firstParam(params.reminderEventId);
  const initialActivityId = firstParam(params.activityId);
  const initialInventoryItemId = firstParam(params.itemId);
  const requestedInventoryDirection = firstParam(params.direction).toUpperCase();
  const initialInventoryDirection = requestedInventoryDirection === "OUT" ? "OUT" : "IN";
  const requestedReturnTo = firstParam(params.returnTo);
  const returnTo = requestedReturnTo === "/operations" ? "/operations" : undefined;

  const [ponds, users, inventoryItems, devices, auth] = await Promise.all([
    prisma.pond.findMany({
      where: { isActive: true, deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    }),
    prisma.inventoryItem.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        unit: true,
        currentStock: true,
        minimumStock: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.device.findMany({
      where: { isActive: true, pond: { is: { deletedAt: null } } },
      select: { id: true, name: true, type: true, pondId: true },
      orderBy: { name: "asc" },
    }),
    getAuthContext(),
  ]);

  const reminderEvent = reminderEventId
    ? await prisma.reminderEvent.findFirst({
      where: {
        id: reminderEventId,
        ...(auth?.user.role === "ADMIN" ? {} : {
          recipients: { some: { userId: auth?.user.id ?? "" } },
        }),
      },
      include: {
        pond: {
          select: {
            id: true,
            name: true,
          },
        },
        triggerItem: {
          select: {
            id: true,
            name: true,
          },
        },
        rule: {
          include: {
            pond: {
              select: {
                id: true,
                name: true,
              },
            },
            assignedTo: {
              select: {
                id: true,
                name: true,
              },
            },
            feederDevice: {
              select: {
                id: true,
                name: true,
              },
            },
            inventoryActions: {
              include: {
                item: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
              orderBy: {
                createdAt: "asc",
              },
            },
          },
        },
      }
    })
    : null;

  const reminderContext: ReminderContext | null = reminderEvent
    ? {
      id: reminderEvent.id,
      pondId: reminderEvent.pondId,
      pondName: reminderEvent.pond?.name ?? null,
      triggerType: reminderEvent.triggerType,
      reason: reminderEvent.reason,
      occurredAt: reminderEvent.occurredAt.toISOString(),
      parameter: reminderEvent.parameter,
      observedValue: decimalToString(reminderEvent.observedValue),
      minimumValue: decimalToString(reminderEvent.minimumValueSnapshot),
      maximumValue: decimalToString(reminderEvent.maximumValueSnapshot),
      maintenanceTask: reminderEvent.maintenanceTaskSnapshot,
      itemName: reminderEvent.triggerItemNameSnapshot,
      stockAtTrigger: decimalToString(reminderEvent.inventoryStockSnapshot),
      minimumStockAtTrigger: decimalToString(
        reminderEvent.inventoryMinimumSnapshot,
      ),
      unitAtTrigger: reminderEvent.inventoryUnitSnapshot,
      instruction: reminderEvent.instructionSnapshot,
      assignedToId: reminderEvent.rule.assignedToId,
      assignedToName: reminderEvent.rule.assignedTo?.name ?? null,
      triggerItemId: reminderEvent.triggerItemId,
      inventoryActions: reminderEvent.rule.inventoryActions.map((action) => ({
        itemId: action.itemId,
        itemName: action.item.name,
        direction: action.direction,
        quantity: String(action.quantity),
        note: action.note ?? "",
      })),
    }
    : null;

  return (
    <ActivitiesWorkspace
      view="form"
      ponds={ponds}
      users={users}
      devices={devices}
      inventoryItems={inventoryItems.map((item) => ({
        ...item,
        currentStock: String(item.currentStock),
        minimumStock: String(item.minimumStock),
      }))}
      initialPondId={reminderContext?.pondId ?? pondIdParam}
      initialReminder={reminderContext}
      currentUserId={auth?.user.id ?? ""}
      initialActivityId={initialActivityId || undefined}
      initialInventoryItemId={initialInventoryItemId || undefined}
      initialInventoryDirection={initialInventoryItemId ? initialInventoryDirection : undefined}
      returnTo={returnTo}
    />
  );
}
