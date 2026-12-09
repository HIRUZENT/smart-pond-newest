import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import ActivitiesWorkspace from "@/components/modules/activities-workspace";

type ActivitiesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function ActivitiesPage({
  searchParams,
}: ActivitiesPageProps) {
  const params = await searchParams;
  const pondIdParam = firstParam(params.pondId);
  const reminderEventId = firstParam(params.reminderEventId);

  // Pengingat yang dibuka dari halaman lain langsung diarahkan ke halaman form.
  if (reminderEventId) {
    const query = new URLSearchParams({ reminderEventId });
    if (pondIdParam) query.set("pondId", pondIdParam);
    redirect(`/activities/new?${query.toString()}`);
  }

  const [ponds, users, inventoryItems, devices, auth] = await Promise.all([
    prisma.pond.findMany({
      where: { isActive: true, deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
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
    prisma.device.findMany({
      where: { isActive: true, pond: { is: { deletedAt: null } } },
      select: { id: true, name: true, type: true, pondId: true },
      orderBy: { name: "asc" },
    }),
    getAuthContext(),
  ]);

  return (
    <ActivitiesWorkspace
      view="list"
      ponds={ponds}
      users={users}
      devices={devices}
      inventoryItems={inventoryItems.map((item) => ({
        ...item,
        currentStock: String(item.currentStock),
        minimumStock: String(item.minimumStock),
      }))}
      initialPondId={pondIdParam}
      initialReminder={null}
      currentUserId={auth?.user.id ?? ""}
    />
  );
}
