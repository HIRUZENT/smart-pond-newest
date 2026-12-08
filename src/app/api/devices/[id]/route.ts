import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";
import { isDeviceArchived } from "@/lib/iot/device-archive";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const existing = await prisma.device.findUnique({ where: { id } });
  if (!existing) return apiError("Perangkat tidak ditemukan.", 404);
  if (isDeviceArchived(existing.metadata)) return apiError("Perangkat sudah dihapus dari daftar aktif.", 410);

  const dose = body?.feederDoseGramsPerThrow === "" || body?.feederDoseGramsPerThrow == null
    ? null : Number(body.feederDoseGramsPerThrow);
  if (dose !== null && (!Number.isFinite(dose) || dose <= 0)) return apiError("Takaran feeder harus lebih besar dari nol.");

  try {
    const data = await prisma.$transaction(async (tx) => {
      const updated = await tx.device.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
          ...(body.deviceCode !== undefined ? { deviceCode: String(body.deviceCode).trim() } : {}),
          ...(body.type !== undefined && ["SENSOR", "FEEDER"].includes(body.type) ? { type: body.type } : {}),
          ...(body.pondId !== undefined ? { pondId: String(body.pondId) } : {}),
          ...(body.topic !== undefined ? { topic: String(body.topic).trim() || null } : {}),
          ...(body.endpoint !== undefined ? { endpoint: String(body.endpoint).trim() || null } : {}),
          ...(body.tokenId !== undefined ? { tokenId: String(body.tokenId).trim() || null } : {}),
          ...(body.isActive === true || body.isActive === "true" ? { isActive: true } : {}),
          ...(body.isActive === false || body.isActive === "false" ? { isActive: false } : {}),
          ...(body.feederDoseGramsPerThrow !== undefined ? { feederDoseGramsPerThrow: dose } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "UPDATE_DEVICE",
          entityType: "DEVICE",
          entityId: id,
          beforeData: { name: existing.name, deviceCode: existing.deviceCode, isActive: existing.isActive },
          afterData: { name: updated.name, deviceCode: updated.deviceCode, isActive: updated.isActive },
        },
      });
      return updated;
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (isPrismaUniqueError(error)) return apiError("Kode perangkat atau token ID sudah digunakan.", 409);
    console.error("UPDATE_DEVICE", error);
    return apiError("Gagal memperbarui perangkat.", 500);
  }
}

