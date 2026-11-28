import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const direction = body?.direction;
  const quantity = Number(body?.quantity);
  const note = String(body?.note ?? "").trim();
  const idempotencyKey = body?.idempotencyKey ? String(body.idempotencyKey) : null;
  if (!["IN", "OUT"].includes(direction) || !Number.isFinite(quantity) || quantity <= 0) {
    return apiError("Arah dan kuantitas mutasi tidak valid.");
  }

  try {
    const data = await prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        const prior = await tx.inventoryMovement.findUnique({ where: { idempotencyKey } });
        if (prior) return prior;
      }
      const item = await tx.inventoryItem.findUnique({ where: { id } });
      if (!item || !item.isActive) throw new Error("ITEM_NOT_FOUND");
      const before = Number(item.currentStock);
      if (direction === "OUT") {
        const changed = await tx.inventoryItem.updateMany({
          where: { id, currentStock: { gte: quantity } },
          data: { currentStock: { decrement: quantity } },
        });
        if (changed.count !== 1) throw new Error("INSUFFICIENT_STOCK");
      } else {
        await tx.inventoryItem.update({
          where: { id },
          data: { currentStock: { increment: quantity } },
        });
      }
      const updated = await tx.inventoryItem.findUniqueOrThrow({ where: { id } });
      const after = Number(updated.currentStock);
      return tx.inventoryMovement.create({
        data: {
          itemId: id,
          direction,
          source: "MANUAL",
          quantity,
          unitSnapshot: item.unit,
          balanceBefore: before,
          balanceAfter: after,
          note: note || null,
          idempotencyKey,
          occurredAt: body?.occurredAt ? new Date(body.occurredAt) : new Date(),
          createdById: auth.context.user.id,
        },
      });
    });
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "ITEM_NOT_FOUND") return apiError("Barang tidak ditemukan atau tidak aktif.", 404);
    if (error instanceof Error && error.message === "INSUFFICIENT_STOCK") return apiError("Stok tidak mencukupi.", 409);
    console.error("CREATE_INVENTORY_MOVEMENT", error);
    return apiError("Gagal mencatat mutasi stok.", 500);
  }
}
