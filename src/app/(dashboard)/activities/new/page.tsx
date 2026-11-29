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

  const [ponds, users, inventoryItems, devices, auth] = await Promise.all([
    prisma.pond.findMany({
      where: { isActive: true },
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
      where: { isActive: true },
      select: { id: true, name: true, type: true, pondId: true },
      orderBy: { name: "asc" },
    }),
    getAuthContext(),
  ]);

  const reminderEvent = reminderEventId
    ? await prisma.reminderEvent.findUnique({
        where: { id: reminderEventId },
        select: {
          id: true,
          pondId: true,
          triggerType: true,
          reason: true,
          occurredAt: true,
          parameter: true,
          observedValue: true,
          minimumValueSnapshot: true,
          maximumValueSnapshot: true,
          maintenanceTaskSnapshot: true,
          triggerItemNameSnapshot: true,
          inventoryStockSnapshot: true,
          inventoryMinimumSnapshot: true,
          inventoryUnitSnapshot: true,
          instructionSnapshot: true,
          pond: { select: { id: true, name: true } },
        },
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
    />
  );
}
