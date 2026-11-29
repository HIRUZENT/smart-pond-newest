import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import ReminderFormClient from "@/components/modules/reminder-form-client";

export default async function NewReminderPage() {
  const context = await getAuthContext();
  if (!context) redirect("/login");

  const [ponds, users, devices, inventoryItems] = await Promise.all([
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
    prisma.device.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        deviceCode: true,
        type: true,
        pondId: true,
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

  return (
    <ReminderFormClient
      ponds={ponds}
      users={users}
      devices={devices}
      inventoryItems={inventoryItems.map((item) => ({
        ...item,
        currentStock: String(item.currentStock),
        minimumStock: String(item.minimumStock),
      }))}
    />
  );
}
