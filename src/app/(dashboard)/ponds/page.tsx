
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";

import PondsListClient from "@/components/modules/ponds/ponds-list-client";
import { isDevicePresenceOnline, readDevicePresence } from "@/lib/iot/firebase-admin";
import { isDeviceArchived } from "@/lib/iot/device-archive";

export default async function PondsPage() {
  const auth = await getAuthContext();

  if (!auth) {
    redirect("/login");
  }
  if (auth.user.mustChangePassword) redirect("/change-password");
  if (auth.user.role !== "ADMIN") redirect("/monitoring");

  const ponds = await prisma.pond.findMany({
    where: {
      deletedAt: null,
    },
    orderBy: {
      name: "asc",
    },
    select: {
      id: true,
      name: true,
      description: true,
      isActive: true,
      devices: {
        select: {
          id: true,
          name: true,
          deviceCode: true,
          type: true,
          isActive: true,
          lastSeenAt: true,
          metadata: true,
        },
      },
    },
  });

  const initialPonds = await Promise.all(
    ponds.map(async (pond) => ({
      id: pond.id,
      name: pond.name,
      description: pond.description,
      isActive: pond.isActive,
      devices: await Promise.all(
        pond.devices
          .filter((device) => !isDeviceArchived(device.metadata))
          .map(async (device) => {
            let presence = {
              status: false,
              lastSeenAt: 0,
              receivedAt: 0,
              source: null as string | null,
              offlineReason: null as string | null,
            };
            try {
              presence = await readDevicePresence(device.deviceCode);
            } catch (error) {
              console.error("PONDS_LIST_DEVICE_PRESENCE_ERROR", {
                deviceCode: device.deviceCode,
                error,
              });
            }
            return {
              id: device.id,
              name: device.name,
              deviceCode: device.deviceCode,
              type: device.type,
              isActive: device.isActive,
              isOnline: device.isActive && isDevicePresenceOnline(presence),
              lastSeenAt: presence.lastSeenAt > 0
                ? new Date(presence.lastSeenAt).toISOString()
                : null,
            };
          })
      ),
    }))
  );

  return <PondsListClient initialPonds={initialPonds} />;
}
