
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";

import RemindersClient from "@/components/modules/reminders-client";

export default async function RemindersPage() {
  const context = await getAuthContext();

  // ==============================================
  // AUTHENTICATION
  // ==============================================

  if (!context) {
    redirect("/login");
  }

  if (context.user.mustChangePassword) {
    redirect("/change-password");
  }

  // ==============================================
  // AUTHORIZATION
  // ==============================================

  if (
    context.user.role !== "ADMIN" &&
    context.user.role !== "PENGELOLA"
  ) {
    redirect("/activities");
  }

  // ==============================================
  // FETCH MASTER DATA
  // ==============================================

  const [
    ponds,
    users,
    inventoryItems,
    feederDevices,
  ] = await Promise.all([
    // Daftar kolam aktif
    prisma.pond.findMany({
      where: {
        isActive: true,
      },

      select: {
        id: true,
        name: true,
        description: true,
      },

      orderBy: {
        name: "asc",
      },
    }),

    // Daftar petugas aktif
    prisma.user.findMany({
      where: {
        isActive: true,
      },

      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },

      orderBy: {
        name: "asc",
      },
    }),

    // Daftar barang persediaan
    prisma.inventoryItem.findMany({
      where: {
        isActive: true,
      },

      select: {
        id: true,
        name: true,
        unit: true,
        minimumStock: true,
      },

      orderBy: {
        name: "asc",
      },
    }),

    // Daftar perangkat automatic feeder
    prisma.device.findMany({
      where: {
        isActive: true,
        type: "FEEDER",

        pond: {
          isActive: true,
        },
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

      orderBy: {
        name: "asc",
      },
    }),
  ]);

  // ==============================================
  // SERIALIZE PRISMA DECIMAL
  // ==============================================

  const serializedInventoryItems = inventoryItems.map(
    (item) => ({
      id: item.id,
      name: item.name,
      unit: item.unit,
      minimumStock: item.minimumStock.toString(),
    })
  );

  // ==============================================
  // RENDER
  // ==============================================

  return (
    <RemindersClient
      ponds={ponds}
      users={users}
      inventoryItems={serializedInventoryItems}
      feederDevices={feederDevices}
    />
  );
}
