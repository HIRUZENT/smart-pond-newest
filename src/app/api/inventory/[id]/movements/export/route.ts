import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { csvCell } from "@/lib/inventory";
import {
  buildInventoryMovementWhere,
  type InventoryMovementDirectionFilter,
  type InventoryMovementRangeFilter,
} from "@/lib/inventory-movements";

type RouteContext = { params: Promise<{ id: string }> };
const VALID_DIRECTIONS = ["ALL", "IN", "OUT"] as const;
const VALID_RANGES = ["THIS_MONTH", "LAST_30_DAYS", "ALL_TIME"] as const;

export async function GET(request: NextRequest, { params }: RouteContext) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const item = await prisma.inventoryItem.findFirst({
    where: { id, isActive: true },
    select: { id: true, name: true },
  });
  if (!item) return apiError("Barang tidak ditemukan atau sudah dinonaktifkan.", 404);

  const paramsQuery = request.nextUrl.searchParams;
  const rawDirection = paramsQuery.get("direction") ?? "ALL";
  const rawRange = paramsQuery.get("range") ?? "THIS_MONTH";
  const search = paramsQuery.get("search")?.trim() ?? "";
  if (!VALID_DIRECTIONS.includes(rawDirection as (typeof VALID_DIRECTIONS)[number])) {
    return apiError("Filter arah mutasi tidak valid.");
  }
  if (!VALID_RANGES.includes(rawRange as (typeof VALID_RANGES)[number])) {
    return apiError("Filter periode riwayat tidak valid.");
  }

  const where = buildInventoryMovementWhere({
    itemId: id,
    direction: rawDirection as InventoryMovementDirectionFilter,
    range: rawRange as InventoryMovementRangeFilter,
    search,
  });

  const movements = await prisma.inventoryMovement.findMany({
    where,
    include: {
      activity: {
        select: {
          title: true,
          pond: { select: { name: true } },
        },
      },
      createdBy: { select: { name: true } },
      feederExecution: {
        select: {
          deviceNameSnapshot: true,
          deviceCodeSnapshot: true,
          activity: {
            select: {
              title: true,
              pond: { select: { name: true } },
            },
          },
        },
      },
    },
    orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
  });

  const headers = [
    "Tanggal",
    "Waktu (WIB)",
    "Arah Mutasi",
    "Kuantitas",
    "Satuan",
    "Aktivitas Operasional",
    "Kolam",
    "Sumber",
    "Petugas / Perangkat",
    "Keterangan",
  ];

  const lines = movements.map((movement) => {
    const activityTitle =
      movement.activity?.title ?? movement.feederExecution?.activity?.title ?? "";
    const pondName =
      movement.activity?.pond?.name ?? movement.feederExecution?.activity?.pond?.name ?? "";
    const isFeeder = movement.source === "FEEDER";
    const performer = isFeeder
      ? movement.feederExecution?.deviceNameSnapshot ?? movement.feederExecution?.deviceCodeSnapshot ?? "Feeder otomatis"
      : movement.createdBy?.name ?? "Sistem";
    return [
      movement.occurredAt.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" }),
      movement.occurredAt.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Jakarta",
      }),
      movement.direction === "IN" ? "Masuk" : "Keluar",
      Number(movement.quantity),
      movement.unitSnapshot,
      activityTitle,
      pondName,
      isFeeder ? "Otomatis / Feeder" : "Manual",
      performer,
      movement.note ?? "",
    ].map(csvCell).join(",");
  });

  const csv = `\uFEFF${[headers.map(csvCell).join(","), ...lines].join("\r\n")}`;
  const safeName = item.name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="riwayat-stok-${safeName || id}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
