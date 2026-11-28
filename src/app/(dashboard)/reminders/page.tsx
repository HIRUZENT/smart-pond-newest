
import { prisma } from "@/lib/prisma";
import RemindersClient from "@/components/modules/reminders-client";

export default async function RemindersPage() {
  const [ponds, users, inventoryItems, feederDevices] =
    await Promise.all([
      prisma.pond.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          description: true,
        },
        orderBy: { name: "asc" },
      }),

      prisma.user.findMany({
        where: {
          isActive: true,
          role: "PENGELOLA",
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
        orderBy: { name: "asc" },
      }),

      prisma.inventoryItem.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          unit: true,
          minimumStock: true,
        },
        orderBy: { name: "asc" },
      }),

      prisma.device.findMany({
        where: {
          isActive: true,
          type: "FEEDER",
          pond: { isActive: true },
        },
        select: {
          id: true,
          name: true,
          deviceCode: true,
          pond: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: { name: "asc" },
      }),
    ]);

  return (
    <RemindersClient
      ponds={ponds}
      users={users}
      inventoryItems={inventoryItems.map((item) => ({
        ...item,
        minimumStock: String(item.minimumStock),
      }))}
      feederDevices={feederDevices}
    />
  );
}
