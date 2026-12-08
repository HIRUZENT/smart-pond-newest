import { notFound, redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import {
  isDevicePresenceOnline,
  readDevicePresence,
} from "@/lib/iot/firebase-admin";
import ReminderFormClient, {
  type ReminderFormInitialRule,
} from "@/components/modules/reminder-form-client";
import LegacyReminderEditClient from "@/components/modules/legacy-reminder-edit-client";

type PageProps = { params: Promise<{ id: string }> };

export default async function EditReminderPage({ params }: PageProps) {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (context.user.mustChangePassword) redirect("/change-password");
  if (context.user.role !== "ADMIN" && context.user.role !== "PENGELOLA") redirect("/activities");

  const { id } = await params;
  const rule = await prisma.reminderRule.findUnique({
    where: { id },
    include: {
      pond: { select: { id: true, name: true } },
      assignedTo: { select: { id: true, name: true } },
      feederDevice: { select: { id: true, name: true, deviceCode: true } },
      feedItem: { select: { id: true, name: true, unit: true } },
      triggerItem: { select: { id: true, name: true, unit: true } },
      conditionGroups: {
        include: { conditions: { orderBy: { createdAt: "asc" } } },
        orderBy: { groupOrder: "asc" },
      },
      inventoryActions: {
        include: { item: { select: { id: true, name: true, unit: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!rule) notFound();

  const [ponds, users, devices, inventoryItems] = await Promise.all([
    prisma.pond.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        phMinimum: true,
        phMaximum: true,
        temperatureMinimum: true,
        temperatureMaximum: true,
        tdsMinimum: true,
        tdsMaximum: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    }),
    prisma.device.findMany({
      where: { isActive: true, pondId: { not: null } },
      select: {
        id: true,
        name: true,
        deviceCode: true,
        type: true,
        pondId: true,
        isActive: true,
        isOnline: true,
        pond: { select: { name: true } },
      },
      orderBy: [{ pond: { name: "asc" } }, { name: "asc" }],
    }),
    prisma.inventoryItem.findMany({
      where: { isActive: true },
      select: { id: true, name: true, unit: true, currentStock: true, minimumStock: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const devicesWithRealtimePresence = await Promise.all(devices.map(async (device) => {
    try {
      const presence = await readDevicePresence(device.deviceCode);
      return { ...device, isOnline: isDevicePresenceOnline(presence) };
    } catch (error) {
      console.error("REMINDER_EDIT_DEVICE_PRESENCE_ERROR", { deviceCode: device.deviceCode, error });
      return { ...device, isOnline: false };
    }
  }));

  const usersForForm = users.filter((user) => user.role === "ADMIN" || user.role === "PENGELOLA");
  const devicesForForm = devicesWithRealtimePresence
    .filter((device) => device.pondId !== null)
    .map((device) => ({ ...device, pondId: device.pondId as string }));
  const inventoryForForm = inventoryItems.map((item) => ({
    ...item,
    currentStock: item.currentStock.toString(),
    minimumStock: item.minimumStock.toString(),
  }));

  if (rule.triggerType !== "DEVICE_METRIC") {
    if (rule.triggerType === "WATER_QUALITY" || rule.triggerType === "MAINTENANCE_SCHEDULE" || rule.triggerType === "INVENTORY_LOW") {
      return (
        <LegacyReminderEditClient
          initialRule={{
            id: rule.id,
            name: rule.name,
            triggerType: rule.triggerType,
            pondId: rule.pondId,
            pondName: rule.pond?.name ?? "",
            parameter: rule.parameter,
            instruction: rule.instruction ?? "",
            actionMode: rule.actionMode,
            assignedToId: rule.assignedToId ?? "",
            feederDeviceId: rule.feederDeviceId ?? "",
            feedItemId: rule.feedItemId ?? "",
            throwCount: rule.throwCount ?? 1,
            minimumValue: rule.minimumValue?.toString() ?? "",
            maximumValue: rule.maximumValue?.toString() ?? "",
            scheduledAt: rule.scheduledAt?.toISOString() ?? "",
            repeatIntervalMinutes: rule.repeatIntervalMinutes?.toString() ?? "",
            maintenanceTask: rule.maintenanceTask ?? rule.name,
            triggerItemId: rule.triggerItemId ?? "",
          }}
          users={usersForForm}
          devices={devicesForForm}
          inventoryItems={inventoryForForm}
        />
      );
    }
    redirect("/reminders");
  }

  if (!rule.pondId) redirect("/reminders");

  const initialRule: ReminderFormInitialRule = {
    id: rule.id,
    name: rule.name,
    pondId: rule.pondId,
    instruction: rule.instruction ?? "",
    assignedToId: rule.assignedToId ?? "",
    actionMode: rule.actionMode === "BOTH" ? "BOTH" : rule.actionMode === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL",
    feederDeviceId: rule.feederDeviceId ?? "",
    feedItemId: rule.feedItemId ?? "",
    throwCount: rule.throwCount ?? 1,
    plannedIterationCount: rule.plannedIterationCount,
    logicBetweenGroups: rule.logicBetweenGroups === "OR" ? "OR" : "AND",
    conditionGroups: rule.conditionGroups.map((group) => ({
      label: group.label,
      logicOperator: group.logicOperator === "OR" ? "OR" : "AND",
      logicToNext: group.logicToNext === "OR" ? "OR" : group.logicToNext === "AND" ? "AND" : null,
      conditions: group.conditions.map((condition) => ({
        source: condition.source,
        parameter: condition.parameter,
        deviceId: condition.deviceId,
        metricKey: condition.metricKey,
        operator: condition.operator,
        value: condition.value.toString(),
        upperValue: condition.upperValue?.toString() ?? null,
      })),
    })),
    inventoryActions: rule.inventoryActions.map((action) => ({
      direction: action.direction,
      itemId: action.itemId,
      quantity: action.quantity.toString(),
    })),
  };

  return (
    <ReminderFormClient
      key={rule.id}
      initialRule={initialRule}
      ponds={ponds.map((pond) => ({
        ...pond,
        phMinimum: pond.phMinimum.toString(),
        phMaximum: pond.phMaximum.toString(),
        temperatureMinimum: pond.temperatureMinimum.toString(),
        temperatureMaximum: pond.temperatureMaximum.toString(),
        tdsMinimum: pond.tdsMinimum.toString(),
        tdsMaximum: pond.tdsMaximum.toString(),
      }))}
      users={usersForForm}
      devices={devicesForForm}
      inventoryItems={inventoryForForm}
    />
  );
}
