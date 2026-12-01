import { notFound, redirect } from "next/navigation";

import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

import PondDetailClient from "@/components/modules/ponds/pond-detail-client";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

export default async function PondDetailPage({
  params,
}: Props) {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  if (context.user.mustChangePassword) {
    redirect("/change-password");
  }

  const { id } = await params;

  const pond = await prisma.pond.findUnique({
    where: {
      id,
    },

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
        orderBy: {
          createdAt: "asc",
        },

        select: {
          id: true,
          name: true,
          deviceCode: true,
          type: true,
          topic: true,
          endpoint: true,
          tokenId: true,
          isActive: true,
          lastSeenAt: true,
          feederDoseGramsPerThrow: true,
        },
      },
    },
  });

  if (!pond) {
    notFound();
  }

  const initialPond = {
    id: pond.id,
    name: pond.name,
    description: pond.description,
    isActive: pond.isActive,
    waterQualityThresholds: {
      phMinimum: pond.phMinimum.toString(),
      phMaximum: pond.phMaximum.toString(),
      temperatureMinimum: pond.temperatureMinimum.toString(),
      temperatureMaximum: pond.temperatureMaximum.toString(),
      tdsMinimum: pond.tdsMinimum.toString(),
      tdsMaximum: pond.tdsMaximum.toString(),
    },

    devices: pond.devices.map((device) => ({
      id: device.id,
      name: device.name,
      deviceCode: device.deviceCode,
      type: device.type,
      topic: device.topic,
      endpoint: device.endpoint,

      // Jangan mengirim token asli ke browser.
      hasToken: Boolean(device.tokenId),

      isActive: device.isActive,

      lastSeenAt:
        device.lastSeenAt?.toISOString() ?? null,

      feederDoseGramsPerThrow:
        device.feederDoseGramsPerThrow?.toString() ?? null,
    })),
  };

  return (
    <PondDetailClient initialPond={initialPond} />
  );
}