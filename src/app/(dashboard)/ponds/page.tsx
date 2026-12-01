
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";

import PondsListClient from "@/components/modules/ponds/ponds-list-client";

export default async function PondsPage() {
  const auth = await getAuthContext();

  if (!auth) {
    redirect("/login");
  }

  const ponds = await prisma.pond.findMany({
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
        },
      },
    },
  });

  const initialPonds = ponds.map((pond) => ({
    id: pond.id,
    name: pond.name,
    description: pond.description,
    isActive: pond.isActive,
    devices: pond.devices.map((device) => ({
      id: device.id,
      name: device.name,
      deviceCode: device.deviceCode,
      type: device.type,
      isActive: device.isActive,
      lastSeenAt: device.lastSeenAt?.toISOString() ?? null,
    })),
  }));

  return <PondsListClient initialPonds={initialPonds} />;
}
