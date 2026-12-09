import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import ReminderFormClient from "@/components/modules/reminder-form-client";
import { isDevicePresenceOnline, readDevicePresence } from "@/lib/iot/firebase-admin";

export default async function NewReminderPage() {
  const context = await getAuthContext();
  if (!context) redirect("/login");

  const [ponds, users, devices, inventoryItems] = await Promise.all([
    prisma.pond.findMany({
      where: { isActive: true },
      select: { id: true, name: true, phMinimum: true, phMaximum: true, temperatureMinimum: true, temperatureMaximum: true, tdsMinimum: true, tdsMaximum: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { isActive: true, role: "PENGELOLA" },
      select: { id: true, name: true, email: true, role: true },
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
      select: {
        id: true,
        name: true,
        unit: true,
        currentStock: true,
        minimumStock: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const devicesWithRealtimePresence = await Promise.all(
    devices.map(async (device) => {
      try {
        const presence = await readDevicePresence(device.deviceCode);
        return {
          ...device,
          isOnline: isDevicePresenceOnline(presence),
        };
      } catch (error) {
        console.error("REMINDER_FORM_DEVICE_PRESENCE_ERROR", {
          deviceCode: device.deviceCode,
          error,
        });
        return { ...device, isOnline: false };
      }
    })
  );

  return (
    <ReminderFormClient
      ponds={ponds.map((pond) => ({ ...pond, phMinimum: String(pond.phMinimum), phMaximum: String(pond.phMaximum), temperatureMinimum: String(pond.temperatureMinimum), temperatureMaximum: String(pond.temperatureMaximum), tdsMinimum: String(pond.tdsMinimum), tdsMaximum: String(pond.tdsMaximum) }))}
      users={users}
      devices={devicesWithRealtimePresence
        .filter((device) => device.pondId !== null)
        .map((device) => ({ ...device, pondId: device.pondId as string }))}
      inventoryItems={inventoryItems.map((item) => ({
        ...item,
        currentStock: String(item.currentStock),
        minimumStock: String(item.minimumStock),
      }))}
    />
  );
}
