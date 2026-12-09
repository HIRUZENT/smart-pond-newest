
import { notFound, redirect } from "next/navigation";

import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

import PondMonitoringDetail from "@/components/modules/pond-monitoring-detail";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

export default async function PondMonitoringDetailPage({
  params,
}: Props) {
  const context = await getAuthContext();

  // Periksa autentikasi
  if (!context) {
    redirect("/login");
  }

  // Periksa kewajiban mengganti password
  if (context.user.mustChangePassword) {
    redirect("/change-password");
  }

  // Hanya ADMIN dan PENGELOLA yang dapat mengakses monitoring
  if (
    !["ADMIN", "PENGELOLA"].includes(context.user.role)
  ) {
    redirect("/activities");
  }

  const { id } = await params;

  // Ambil data kolam
  const pond = await prisma.pond.findFirst({
    where: {
      id,
      deletedAt: null,
    },
    select: {
      id: true,
    },
  });

  // Kolam tidak ditemukan
  if (!pond) {
    notFound();
  }

  return <PondMonitoringDetail pondId={pond.id} />;
}
