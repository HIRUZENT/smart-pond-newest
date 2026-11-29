import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { getInventoryStatus } from "@/lib/inventory";
import InventoryDetailClient from "@/components/modules/inventory/inventory-detail-client";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function InventoryDetailPage({ params }: PageProps) {
  const context = await getAuthContext();
  if (!context) redirect("/login");

  const { id } = await params;
  const item = await prisma.inventoryItem.findFirst({
    where: { id, isActive: true },
    include: { _count: { select: { movements: true } } },
  });

  if (!item) notFound();

  const currentStock = Number(item.currentStock);
  const minimumStock = Number(item.minimumStock);
  const canManage =
    context.user.role === "ADMIN" || context.user.role === "PENGELOLA";

  return (
    <InventoryDetailClient
      canManage={canManage}
      initialItem={{
        id: item.id,
        name: item.name,
        unit: item.unit,
        currentStock,
        minimumStock,
        status: getInventoryStatus(currentStock, minimumStock),
        movementCount: item._count.movements,
      }}
    />
  );
}
