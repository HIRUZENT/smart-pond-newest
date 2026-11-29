import type { InventoryStatus } from "@/lib/inventory";

const STATUS_CONFIG: Record<InventoryStatus, { label: string; className: string }> = {
  AMAN: {
    label: "Aman",
    className: "border-green-200 bg-green-100 text-green-800",
  },
  STOK_RENDAH: {
    label: "Stok Rendah",
    className: "border-amber-200 bg-amber-100 text-amber-800",
  },
  HABIS: {
    label: "Habis",
    className: "border-red-200 bg-red-100 text-red-700",
  },
};

export default function InventoryStatusBadge({
  status,
}: {
  status: InventoryStatus;
}) {
  const config = STATUS_CONFIG[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${config.className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {config.label}
    </span>
  );
}
