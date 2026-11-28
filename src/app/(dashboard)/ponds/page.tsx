import ModuleWorkspace from "@/components/modules/module-workspace";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { redirect } from "next/navigation";

export default async function PondsPage() {
  const auth = await getAuthContext();
  if (!auth || auth.user.role !== "ADMIN") redirect("/dashboard");
  const ponds = await prisma.pond.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return <div className="space-y-8">
    <ModuleWorkspace title="Daftar Kolam" description="Kelola identitas kolam. Kolam yang dinonaktifkan tetap menyimpan seluruh histori." endpoint="/api/ponds"
      fields={[
        { name: "name", label: "Nama Kolam", required: true },
        { name: "description", label: "Deskripsi", type: "textarea" },
        { name: "isActive", label: "Status Kolam", type: "select", options: [{ value: "true", label: "Aktif" }, { value: "false", label: "Nonaktif" }] },
      ]}
      columns={[
        { key: "name", label: "Kolam" }, { key: "_count.devices", label: "Jumlah Perangkat" },
        { key: "isActive", label: "Status" }, { key: "createdAt", label: "Dibuat" },
      ]}
    />
    <ModuleWorkspace title="Konfigurasi Perangkat" description="Perangkat sensor dan feeder dikelola dalam konteks kolam yang terhubung." endpoint="/api/devices"
      fields={[
        { name: "pondId", label: "Kolam", type: "select", required: true, options: ponds.map(p => ({ value: p.id, label: p.name })) },
        { name: "name", label: "Nama Perangkat", required: true },
        { name: "deviceCode", label: "Identitas / Serial ID", required: true },
        { name: "type", label: "Jenis Perangkat", type: "select", required: true, options: [{ value: "SENSOR", label: "Sensor" }, { value: "FEEDER", label: "Auto Feeder" }] },
        { name: "topic", label: "Topic" },
        { name: "endpoint", label: "Endpoint" },
        { name: "tokenId", label: "Token ID" },
        { name: "feederDoseGramsPerThrow", label: "Takaran per Lemparan (gram)", type: "number" },
        { name: "isActive", label: "Status Perangkat", type: "select", options: [{ value: "true", label: "Aktif" }, { value: "false", label: "Nonaktif" }] },
      ]}
      columns={[
        { key: "name", label: "Perangkat" }, { key: "deviceCode", label: "Serial ID" },
        { key: "type", label: "Jenis" }, { key: "pond.name", label: "Kolam" },
        { key: "isActive", label: "Status" }, { key: "lastSeenAt", label: "Terakhir Terhubung" },
      ]}
    />
  </div>;
}
