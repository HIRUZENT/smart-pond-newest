
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";

import PondsListClient from "@/components/modules/ponds/ponds-list-client";

export default async function PondsPage() {
  const auth = await getAuthContext();

  if (!auth) {
    redirect("/login");
  }

  // FR-7: Pengelolaan kolam hanya untuk ADMIN.
  if (auth.user.role !== "ADMIN") {
    redirect("/monitoring");
  }

  const ponds = await prisma.pond.findMany({
    orderBy: {
      name: "asc",
    },
    include: {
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

  return (
    <PondsListClient initialPonds={ponds} />
  );
}
