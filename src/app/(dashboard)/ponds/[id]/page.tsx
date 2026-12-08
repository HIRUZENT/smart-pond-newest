import { notFound, redirect } from "next/navigation";

import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import PondDetailClient from "@/components/modules/ponds/pond-detail-client";
import { isDevicePresenceOnline, readDevicePresence } from "@/lib/iot/firebase-admin";
import { isDeviceArchived } from "@/lib/iot/device-archive";

type Props = { params: Promise<{ id: string }> };

export default async function PondDetailPage({ params }: Props) {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (context.user.mustChangePassword) redirect("/change-password");
  if (context.user.role !== "ADMIN") redirect("/monitoring");

  const { id } = await params;
  const pond = await prisma.pond.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      isActive: true,
      phMinimum: true,
      phMaximum: true,
      temperatureMinimum: true,
      temperatureMaximum: true,
      tdsMinimum: true,
      tdsMaximum: true,
      devices: {
        where: { pondId: id },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          deviceCode: true,
          type: true,
          isActive: true,
          isOnline: true,
          lastSeenAt: true,
          metadata: true,
          feederDoseGramsPerThrow: true,
        },
      },
    },
  });

  if (!pond) notFound();

  // Convert Prisma Decimal/Date values to plain serializable values.
  const initialPond = {
    id: pond.id,
    name: pond.name,
    description: pond.description,
    isActive: pond.isActive,
    waterQualityThresholds: {
      phMinimum: Number(pond.phMinimum),
      phMaximum: Number(pond.phMaximum),
      temperatureMinimum: Number(pond.temperatureMinimum),
      temperatureMaximum: Number(pond.temperatureMaximum),
      tdsMinimum: Number(pond.tdsMinimum),
      tdsMaximum: Number(pond.tdsMaximum),
    },
    devices: await Promise.all(
      pond.devices.filter((device) => !isDeviceArchived(device.metadata)).map(async (device) => {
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
          console.error("POND_DETAIL_DEVICE_PRESENCE_ERROR", {
            deviceCode: device.deviceCode,
            error,
          });
        }
        return {
          id: device.id,
          pondId: id,
          name: device.name,
          deviceCode: device.deviceCode,
          type: device.type,
          isActive: device.isActive,
          isOnline: device.isActive && isDevicePresenceOnline(presence),
          lastSeenAt: presence.lastSeenAt > 0
            ? new Date(presence.lastSeenAt).toISOString()
            : null,
          feederDoseGramsPerThrow: device.feederDoseGramsPerThrow?.toString() ?? null,
        };
      })
    ),
  };

  return <PondDetailClient initialPond={initialPond} />;
}
