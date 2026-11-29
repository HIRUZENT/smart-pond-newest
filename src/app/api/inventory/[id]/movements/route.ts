import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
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
    select: { id: true },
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

  const requestedPage = Math.max(1, Number.parseInt(paramsQuery.get("page") ?? "1", 10) || 1);
  const requestedLimit = Number.parseInt(paramsQuery.get("limit") ?? "10", 10) || 10;
  const limit = Math.min(100, Math.max(1, requestedLimit));
  const direction = rawDirection as InventoryMovementDirectionFilter;
  const range = rawRange as InventoryMovementRangeFilter;

  const baseWhere = buildInventoryMovementWhere({
    itemId: id,
    direction: "ALL",
    range,
    search,
  });
  const where = buildInventoryMovementWhere({
    itemId: id,
    direction,
    range,
    search,
  });

  const [total, totalAll, totalIn, totalOut, totalHistory] = await Promise.all([
    prisma.inventoryMovement.count({ where }),
    prisma.inventoryMovement.count({ where: baseWhere }),
    prisma.inventoryMovement.count({
      where: { ...baseWhere, direction: "IN" },
    }),
    prisma.inventoryMovement.count({
      where: { ...baseWhere, direction: "OUT" },
    }),
    prisma.inventoryMovement.count({ where: { itemId: id } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const rows = await prisma.inventoryMovement.findMany({
    where,
    include: {
      activity: {
        select: {
          id: true,
          title: true,
          pond: { select: { name: true } },
        },
      },
      createdBy: { select: { id: true, name: true, role: true } },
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
    skip: (page - 1) * limit,
    take: limit,
  });

  const data = rows.map((movement) => ({
    id: movement.id,
    direction: movement.direction,
    source: movement.source,
    quantity: Number(movement.quantity),
    unitSnapshot: movement.unitSnapshot,
    occurredAt: movement.occurredAt.toISOString(),
    note: movement.note,
    activityTitle:
      movement.activity?.title ?? movement.feederExecution?.activity?.title ?? null,
    pondName:
      movement.activity?.pond?.name ?? movement.feederExecution?.activity?.pond?.name ?? null,
    createdBy: movement.createdBy
      ? {
          id: movement.createdBy.id,
          name: movement.createdBy.name,
          role: movement.createdBy.role,
        }
      : null,
    deviceName: movement.feederExecution?.deviceNameSnapshot ?? null,
  }));

  return NextResponse.json({
    success: true,
    data,
    counts: {
      ALL: totalAll,
      IN: totalIn,
      OUT: totalOut,
    },
    meta: {
      page,
      limit,
      total,
      totalPages,
      totalHistory,
      hasAnyHistory: totalHistory > 0,
    },
  });
}
