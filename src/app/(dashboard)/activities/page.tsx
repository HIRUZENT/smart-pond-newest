import ModuleWorkspace from "@/components/modules/module-workspace";
import { prisma } from "@/lib/prisma";
export default async function ActivitiesPage() {
  const ponds = await prisma.pond.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const users = await prisma.user.findMany({ where: { isActive: true, role: "PENGELOLA" }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return <ModuleWorkspace title="Pencatatan Operasional Kolam" description="Catat aktivitas, kolam, penugasan, dan status tindak lanjut." endpoint="/api/activities"
    fields={[
      { name: "title", label: "Nama Aktivitas", required: true },
      { name: "pondId", label: "Kolam", type: "select", required: true, options: ponds.map(p => ({ value: p.id, label: p.name })) },
      { name: "activityType", label: "Jenis Aktivitas", type: "select", required: true, options: [
        { value: "FEEDING", label: "Pemberian Pakan" }, { value: "WATER_CHANGE", label: "Pergantian Air" },
        { value: "WATER_ADDITION", label: "Penambahan Air" }, { value: "AERATOR_USE", label: "Penggunaan Aerator" },
        { value: "POND_CLEANING", label: "Pembersihan Kolam" }, { value: "WATER_QUALITY_CHECK", label: "Pemeriksaan Kualitas Air" },
        { value: "PROBIOTIC_TREATMENT", label: "Pemberian Probiotik" }, { value: "FOLLOW_UP", label: "Tindak Lanjut" }, { value: "OTHER", label: "Lainnya" },
      ]},
      { name: "activityAt", label: "Waktu Aktivitas", type: "datetime-local", required: true },
      { name: "status", label: "Status", type: "select", required: true, options: [
        { value: "TODO", label: "Untuk Dilakukan" }, { value: "IN_PROGRESS", label: "Sedang Dilakukan" }, { value: "COMPLETED", label: "Selesai" },
      ]},
      { name: "description", label: "Keterangan", type: "textarea" },
      { name: "instruction", label: "Arahan Tindakan", type: "textarea" },
      { name: "actionTaken", label: "Tindakan yang Dilakukan", type: "textarea" },
      { name: "result", label: "Hasil", type: "textarea" },
    ]}
    columns={[
      { key: "title", label: "Aktivitas" }, { key: "pond.name", label: "Kolam" },
      { key: "activityType", label: "Jenis" }, { key: "activityAt", label: "Waktu" }, { key: "status", label: "Status" },
    ]}
  />;
}
