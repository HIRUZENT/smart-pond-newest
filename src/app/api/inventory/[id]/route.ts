import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";
import { getInventoryStatus } from "@/lib/inventory";
import { createInventoryLowAlertOnCrossing } from "@/lib/inventory-low-alerts";
import { sendPushToUsers } from "@/lib/web-push";

type RouteContext = { params: Promise<{ id: string }> };

function hasAtMostThreeDecimals(value: number) {
  const scaled = value * 1000;
  return Math.abs(scaled - Math.round(scaled)) < 1e-7;
}

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const item = await prisma.inventoryItem.findFirst({
    where: { id, isActive: true },
    include: { _count: { select: { movements: true } } },
  });

  if (!item) return apiError("Barang tidak ditemukan atau sudah dinonaktifkan.", 404);

  const currentStock = Number(item.currentStock);
  const minimumStock = Number(item.minimumStock);

  return NextResponse.json({
    success: true,
    data: {
      id: item.id,
      name: item.name,
      unit: item.unit,
      currentStock,
      minimumStock,
      status: getInventoryStatus(currentStock, minimumStock),
      movementCount: item._count.movements,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    },
  });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return apiError("Data perubahan barang tidak valid.");
  }
  const payload = body as Record<string, unknown>;

  const existing = await prisma.inventoryItem.findFirst({
    where: { id, isActive: true },
    include: { _count: { select: { movements: true } } },
  });
  if (!existing) return apiError("Barang tidak ditemukan atau sudah dinonaktifkan.", 404);

  const name = payload.name === undefined
    ? existing.name
    : typeof payload.name === "string" ? payload.name.trim() : "";
  const unit = payload.unit === undefined
    ? existing.unit
    : typeof payload.unit === "string" ? payload.unit.trim() : "";
  const minimumStock = payload.minimumStock === undefined
    ? Number(existing.minimumStock)
    : Number(payload.minimumStock);

  if (
    !name || name.length > 120 ||
    !unit || unit.length > 30 ||
    !Number.isFinite(minimumStock) || minimumStock < 0 ||
    !hasAtMostThreeDecimals(minimumStock)
  ) {
    return apiError("Nama barang, satuan, dan batas minimum harus valid. Batas minimum tidak boleh negatif dan maksimal 3 angka desimal.");
  }

  const unitChanged = unit !== existing.unit;
  const hasStockHistory = existing._count.movements > 0 || Number(existing.currentStock) > 0;
  if (unitChanged && hasStockHistory && payload.confirmUnitChange !== true) {
    return apiError(
      "Barang sudah memiliki saldo atau riwayat mutasi. Konfirmasi bahwa penyesuaian satuan telah diperiksa sebelum mengubah satuan.",
      409,
    );
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const data = await tx.inventoryItem.update({
        where: { id },
        data: { name, unit, minimumStock },
      });

      const currentStock = Number(data.currentStock);
      const previousMinimum = Number(existing.minimumStock);
      const lowAlert = minimumStock !== previousMinimum
        ? await createInventoryLowAlertOnCrossing(tx, {
            item: { id: data.id, name: data.name, unit: data.unit, minimumStock },
            beforeStock: currentStock,
            afterStock: currentStock,
            previouslyLow: currentStock < previousMinimum,
            transitionId: `THRESHOLD-${data.updatedAt.getTime()}`,
            actorId: auth.context.user.id,
          })
        : null;
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "UPDATE_INVENTORY_ITEM",
          entityType: "INVENTORY_ITEM",
          entityId: id,
          beforeData: {
            name: existing.name,
            unit: existing.unit,
            minimumStock: Number(existing.minimumStock),
          },
          afterData: {
            name: data.name,
            unit: data.unit,
            minimumStock: Number(data.minimumStock),
          },
        },
      });
      return { data, lowAlert };
    });

    if (updated.lowAlert?.userIds.length) {
      try {
        await sendPushToUsers(updated.lowAlert.userIds, {
          title: "SMART-POND - Stok Minimum",
          body: updated.lowAlert.reason.slice(0, 180),
          url: `/activities/new?reminderEventId=${encodeURIComponent(updated.lowAlert.eventId)}`,
          tag: `reminder-${updated.lowAlert.eventId}`,
        });
      } catch (pushError) {
        console.error("INVENTORY_LOW_PUSH_ERROR", pushError);
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        ...updated.data,
        currentStock: Number(updated.data.currentStock),
        minimumStock: Number(updated.data.minimumStock),
        status: getInventoryStatus(Number(updated.data.currentStock), Number(updated.data.minimumStock)),
        movementCount: existing._count.movements,
      },
    });
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return apiError("Nama barang sudah digunakan. Gunakan nama barang lain.", 409);
    }
    console.error("UPDATE_INVENTORY_ITEM", error);
    return apiError("Gagal memperbarui informasi barang.", 500);
  }
}
