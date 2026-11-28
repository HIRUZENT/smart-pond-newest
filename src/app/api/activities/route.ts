import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const pondId = request.nextUrl.searchParams.get("pondId");
  const status = request.nextUrl.searchParams.get("status");
  const data = await prisma.operationalActivity.findMany({
    where: {
      ...(pondId ? { pondId } : {}),
      ...(status && ["TODO", "IN_PROGRESS", "COMPLETED"].includes(status) ? { status: status as any } : {}),
    },
    include: {
      pond: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
      assignedTo: { select: { id: true, name: true } },
      performedBy: { select: { id: true, name: true } },
      expenses: true,
      inventoryMovements: { include: { item: { select: { name: true, unit: true } } } },
    },
    orderBy: { activityAt: "desc" },
    take: 200,
  });
  return NextResponse.json({ success: true, data });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const pondId = String(body?.pondId ?? "");
  const title = String(body?.title ?? "").trim();
  const activityType = body?.activityType;
  const activityAt = body?.activityAt ? new Date(body.activityAt) : new Date();
  const status = body?.status ?? "COMPLETED";
  if (!pondId || !title || !["FEEDING","WATER_CHANGE","WATER_ADDITION","AERATOR_USE","POND_CLEANING","WATER_QUALITY_CHECK","PROBIOTIC_TREATMENT","FOLLOW_UP","INVENTORY_ADJUSTMENT","OTHER"].includes(activityType) ||
      !["TODO","IN_PROGRESS","COMPLETED"].includes(status) || Number.isNaN(activityAt.getTime())) {
    return apiError("Data aktivitas tidak lengkap atau tidak valid.");
  }
  const pond = await prisma.pond.findUnique({ where: { id: pondId } });
  if (!pond || !pond.isActive) return apiError("Kolam tidak ditemukan atau tidak aktif.", 404);

  try {
    const data = await prisma.$transaction(async (tx) => {
      const activity = await tx.operationalActivity.create({
        data: {
          pondId, title, activityType, activityAt, status,
          source: "MANUAL",
          instruction: body.instruction ? String(body.instruction) : null,
          description: body.description ? String(body.description) : null,
          assignedToId: body.assignedToId || null,
          performedById: status === "COMPLETED" ? auth.context.user.id : null,
          performedAt: status === "COMPLETED" ? new Date() : null,
          actionTaken: body.actionTaken ? String(body.actionTaken) : null,
          result: body.result ? String(body.result) : null,
          completedAt: status === "COMPLETED" ? new Date() : null,
          createdById: auth.context.user.id,
        },
      });
      await tx.activityStatusHistory.create({
        data: { activityId: activity.id, toStatus: status, note: "Aktivitas dibuat", changedById: auth.context.user.id },
      });

      const expenses = Array.isArray(body.expenses) ? body.expenses : [];
      for (const expense of expenses) {
        const amount = Number(expense.amount);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("INVALID_EXPENSE");
        await tx.activityExpense.create({
          data: {
            activityId: activity.id,
            category: ["FEED","MEDICINE","ELECTRICITY","MAINTENANCE","EQUIPMENT","TRANSPORT","OTHER"].includes(expense.category) ? expense.category : "OTHER",
            amount,
            spentAt: expense.spentAt ? new Date(expense.spentAt) : activityAt,
            description: expense.description ? String(expense.description) : null,
          },
        });
      }

      const movements = Array.isArray(body.inventoryMovements) ? body.inventoryMovements : [];
      for (const movement of movements) {
        const quantity = Number(movement.quantity);
        if (!movement.itemId || !["IN","OUT"].includes(movement.direction) || !Number.isFinite(quantity) || quantity <= 0) throw new Error("INVALID_MOVEMENT");
        const item = await tx.inventoryItem.findUnique({ where: { id: movement.itemId } });
        if (!item || !item.isActive) throw new Error("ITEM_NOT_FOUND");
        const before = Number(item.currentStock);
        if (movement.direction === "OUT") {
          const changed = await tx.inventoryItem.updateMany({
            where: { id: item.id, currentStock: { gte: quantity } },
            data: { currentStock: { decrement: quantity } },
          });
          if (changed.count !== 1) throw new Error("INSUFFICIENT_STOCK");
        } else {
          await tx.inventoryItem.update({
            where: { id: item.id },
            data: { currentStock: { increment: quantity } },
          });
        }
        const updatedItem = await tx.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
        await tx.inventoryMovement.create({
          data: {
            itemId: item.id, activityId: activity.id,
            direction: movement.direction, source: "MANUAL", quantity,
            unitSnapshot: item.unit, balanceBefore: before, balanceAfter: Number(updatedItem.currentStock),
            note: movement.note ? String(movement.note) : null,
            occurredAt: activityAt, createdById: auth.context.user.id,
          },
        });
      }

      await tx.auditLog.create({
        data: { actorId: auth.context.user.id, action: "CREATE_ACTIVITY", entityType: "OPERATIONAL_ACTIVITY", entityId: activity.id },
      });
      return tx.operationalActivity.findUniqueOrThrow({
        where: { id: activity.id },
        include: { pond: true, expenses: true, inventoryMovements: { include: { item: true } } },
      });
    });
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVALID_EXPENSE" || message === "INVALID_MOVEMENT") return apiError("Rincian pengeluaran atau mutasi barang tidak valid.");
    if (message === "ITEM_NOT_FOUND") return apiError("Barang tidak ditemukan atau tidak aktif.", 404);
    if (message === "INSUFFICIENT_STOCK") return apiError("Stok tidak mencukupi untuk aktivitas ini.", 409);
    console.error("CREATE_ACTIVITY", error);
    return apiError("Gagal menyimpan aktivitas.", 500);
  }
}
