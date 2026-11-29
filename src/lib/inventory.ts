export type InventoryStatus = "AMAN" | "STOK_RENDAH" | "HABIS";
export type InventoryStatusFilter = "ALL" | InventoryStatus;

export function getInventoryStatus(
  currentStock: number,
  minimumStock: number,
): InventoryStatus {
  if (currentStock <= 0) return "HABIS";
  if (currentStock <= minimumStock) return "STOK_RENDAH";
  return "AMAN";
}

export function formatInventoryQuantity(value: number | string): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "0";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 3,
  }).format(numeric);
}

export function getJakartaStartOfMonth(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  // Midnight at the start of the month in WIB, represented as UTC.
  return new Date(Date.UTC(year, month - 1, 1) - 7 * 60 * 60 * 1000);
}

export function getInventoryRangeStart(
  range: string | null,
  now = new Date(),
): Date | null {
  if (range === "ALL_TIME") return null;
  if (range === "LAST_30_DAYS") {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  return getJakartaStartOfMonth(now);
}

export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}
