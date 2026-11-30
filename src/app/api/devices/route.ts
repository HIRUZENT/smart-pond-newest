import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const pondId = request.nextUrl.searchParams.get("pondId");
  const data = await prisma.device.findMany({
    where: pondId ? { pondId } : {},
    include: { pond: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ success: true, data });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const pondId = String(body?.pondId ?? "");
  const name = String(body?.name ?? "").trim();
  const deviceCode = String(body?.deviceCode ?? "").trim();
  const type = body?.type;
  if (!pondId || !name || !deviceCode || !["SENSOR", "FEEDER"].includes(type)) {
    return apiError("Kolam, nama, kode perangkat, dan jenis perangkat wajib valid.");
  }
  const pond = await prisma.pond.findUnique({ where: { id: pondId } });
  if (!pond || !pond.isActive) return apiError("Kolam tidak ditemukan atau tidak aktif.", 404);

  const dose = body?.feederDoseGramsPerThrow === "" || body?.feederDoseGramsPerThrow == null
    ? null : Number(body.feederDoseGramsPerThrow);
  if (dose !== null && (!Number.isFinite(dose) || dose <= 0)) return apiError("Takaran feeder harus lebih besar dari nol.");

  try {
    const data = await prisma.$transaction(async (tx) => {
      const device = await tx.device.create({
        data: {
          pondId, name, deviceCode, type,
          topic: body.topic ? String(body.topic).trim() : null,
          endpoint: body.endpoint ? String(body.endpoint).trim() : null,
          tokenId: body.tokenId ? String(body.tokenId).trim() : null,
          feederDoseGramsPerThrow: dose,
          metadata: body.metadata && typeof body.metadata === "object" ? body.metadata : undefined,
          createdById: auth.context.user.id,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "CREATE_DEVICE",
          entityType: "DEVICE",
          entityId: device.id,
          afterData: { name, deviceCode, type, pondId },
        },
      });
      return device;
    });
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    if (isPrismaUniqueError(error)) return apiError("Kode perangkat atau token ID sudah digunakan.", 409);
    console.error("CREATE_DEVICE", error);
    return apiError("Gagal membuat perangkat.", 500);
  }
}
