import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const data = await prisma.inventoryItem.findUnique({
    where: { id },
    include: { movements: { include: { activity: { select: { id: true, title: true } }, createdBy: { select: { name: true } } }, orderBy: { occurredAt: "desc" }, take: 100 } },
  });
  if (!data) return apiError("Barang tidak ditemukan.", 404);
  return NextResponse.json({ success: true, data });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const existing = await prisma.inventoryItem.findUnique({ where: { id } });
  if (!existing) return apiError("Barang tidak ditemukan.", 404);
  const minimumStock = body?.minimumStock === undefined ? undefined : Number(body.minimumStock);
  if (minimumStock !== undefined && (!Number.isFinite(minimumStock) || minimumStock < 0)) return apiError("Batas minimum stok tidak valid.");
  try {
    const data = await prisma.inventoryItem.update({
      where: { id },
      data: {
        ...(body?.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body?.unit !== undefined ? { unit: String(body.unit).trim() } : {}),
        ...(minimumStock !== undefined ? { minimumStock } : {}),
        ...(typeof body?.isActive === "boolean" ? { isActive: body.isActive } : {}),
      },
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (isPrismaUniqueError(error)) return apiError("Nama barang sudah digunakan.", 409);
    console.error("UPDATE_INVENTORY_ITEM", error);
    return apiError("Gagal memperbarui barang.", 500);
  }
}
