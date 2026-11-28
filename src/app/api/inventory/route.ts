import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const search = request.nextUrl.searchParams.get("search")?.trim() ?? "";
  const status = request.nextUrl.searchParams.get("status");
  const data = await prisma.inventoryItem.findMany({
    where: { ...(search ? { name: { contains: search } } : {}), ...(status === "active" ? { isActive: true } : {}) },
    include: { _count: { select: { movements: true } } },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ success: true, data });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  const unit = String(body?.unit ?? "").trim();
  const minimumStock = Number(body?.minimumStock ?? 0);
  if (!name || !unit || name.length > 120 || unit.length > 30 || !Number.isFinite(minimumStock) || minimumStock < 0) {
    return apiError("Nama, satuan, dan batas minimum stok harus valid.");
  }
  try {
    const data = await prisma.inventoryItem.create({
      data: { name, unit, minimumStock, currentStock: 0, createdById: auth.context.user.id },
    });
    await prisma.auditLog.create({
      data: { actorId: auth.context.user.id, action: "CREATE_INVENTORY_ITEM", entityType: "INVENTORY_ITEM", entityId: data.id },
    });
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    if (isPrismaUniqueError(error)) return apiError("Nama barang sudah digunakan.", 409);
    console.error("CREATE_INVENTORY_ITEM", error);
    return apiError("Gagal membuat barang.", 500);
  }
}
