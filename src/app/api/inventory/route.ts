import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";
import { getInventoryStatus } from "@/lib/inventory";
import { createInventoryLowAlertOnCrossing } from "@/lib/inventory-low-alerts";
import { sendPushToUsers } from "@/lib/web-push";

const PAGE_SIZE_DEFAULT = 6;
const PAGE_SIZE_MAX = 50;
const VALID_STATUS_FILTERS = [
  "ALL",
  "AMAN",
  "STOK_RENDAH",
  "HABIS",
] as const;

function hasAtMostThreeDecimals(value: number) {
  const scaled = value * 1000;
  return Math.abs(scaled - Math.round(scaled)) < 1e-7;
}

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const search = params.get("search")?.trim().toLocaleLowerCase("id-ID") ?? "";
  const rawStatus = params.get("status") ?? "ALL";
  if (!VALID_STATUS_FILTERS.includes(rawStatus as (typeof VALID_STATUS_FILTERS)[number])) {
    return apiError("Filter status persediaan tidak valid.");
  }

  const requestedPage = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const requestedLimit = Number.parseInt(params.get("limit") ?? String(PAGE_SIZE_DEFAULT), 10) || PAGE_SIZE_DEFAULT;
  const limit = Math.min(PAGE_SIZE_MAX, Math.max(1, requestedLimit));

  const items = await prisma.inventoryItem.findMany({
    where: { isActive: true },
    include: { _count: { select: { movements: true } } },
    orderBy: { name: "asc" },
  });

  const normalized = items.map((item) => {
    const currentStock = Number(item.currentStock);
    const minimumStock = Number(item.minimumStock);
    return {
      id: item.id,
      name: item.name,
      unit: item.unit,
      currentStock,
      minimumStock,
      status: getInventoryStatus(currentStock, minimumStock),
      movementCount: item._count.movements,
    };
  });

  const counts = {
    ALL: normalized.length,
    AMAN: normalized.filter((item) => item.status === "AMAN").length,
    STOK_RENDAH: normalized.filter((item) => item.status === "STOK_RENDAH").length,
    HABIS: normalized.filter((item) => item.status === "HABIS").length,
  };

  const filtered = normalized.filter((item) => {
    const matchesSearch = !search || item.name.toLocaleLowerCase("id-ID").includes(search);
    const matchesStatus = rawStatus === "ALL" || item.status === rawStatus;
    return matchesSearch && matchesStatus;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const data = filtered.slice((page - 1) * limit, page * limit);

  return NextResponse.json({
    success: true,
    data,
    counts,
    meta: { page, limit, total, totalPages },
  });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return apiError("Data barang tidak valid.");
  }

  const payload = body as Record<string, unknown>;
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  const unit = typeof payload.unit === "string" ? payload.unit.trim() : "";
  const minimumStock = Number(payload.minimumStock);

  if (
    !name ||
    name.length > 120 ||
    !unit ||
    unit.length > 30 ||
    !Number.isFinite(minimumStock) ||
    minimumStock < 0 ||
    !hasAtMostThreeDecimals(minimumStock)
  ) {
    return apiError("Nama barang, satuan, dan batas minimum harus diisi dengan benar. Batas minimum tidak boleh negatif dan maksimal 3 angka desimal.");
  }

  try {
    const data = await prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.create({
        data: {
          name,
          unit,
          minimumStock,
          currentStock: 0,
          createdById: auth.context.user.id,
        },
      });
      const lowAlert = minimumStock > 0
        ? await createInventoryLowAlertOnCrossing(tx, {
            item: { id: item.id, name: item.name, unit: item.unit, minimumStock },
            beforeStock: minimumStock + 1,
            afterStock: 0,
            previouslyLow: false,
            transitionId: "INITIAL",
            actorId: auth.context.user.id,
          })
        : null;
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "CREATE_INVENTORY_ITEM",
          entityType: "INVENTORY_ITEM",
          entityId: item.id,
          afterData: {
            name: item.name,
            unit: item.unit,
            minimumStock: Number(item.minimumStock),
            currentStock: 0,
          },
        },
      });
      return { item, lowAlert };
    });

    if (data.lowAlert?.userIds.length) {
      try {
        await sendPushToUsers(data.lowAlert.userIds, {
          title: "SMART-POND - Stok Minimum",
          body: data.lowAlert.reason.slice(0, 180),
          url: `/activities/new?reminderEventId=${encodeURIComponent(data.lowAlert.eventId)}`,
          tag: `reminder-${data.lowAlert.eventId}`,
        });
      } catch (pushError) {
        console.error("INVENTORY_LOW_PUSH_ERROR", pushError);
      }
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          ...data.item,
          currentStock: Number(data.item.currentStock),
          minimumStock: Number(data.item.minimumStock),
          status: getInventoryStatus(Number(data.item.currentStock), Number(data.item.minimumStock)),
          movementCount: 0,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return apiError("Nama barang sudah digunakan. Gunakan nama barang lain.", 409);
    }
    console.error("CREATE_INVENTORY_ITEM", error);
    return apiError("Gagal menyimpan barang persediaan.", 500);
  }
}
