import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";
import { writeDevicePresence } from "@/lib/iot/firebase-admin";
import { isDeviceArchived, withDeviceArchivedMetadata } from "@/lib/iot/device-archive";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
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


export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const existing = await prisma.device.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      deviceCode: true,
      type: true,
      pondId: true,
      isActive: true,
      isOnline: true,
      lastSeenAt: true,
      apiTokenHash: true,
      tokenId: true,
      metadata: true,
    },
  });

  if (!existing) return apiError("Perangkat tidak ditemukan.", 404);

  if (
    !existing.isActive &&
    !existing.apiTokenHash &&
    !existing.tokenId &&
    existing.metadata &&
    typeof existing.metadata === "object" &&
    !Array.isArray(existing.metadata) &&
    (existing.metadata as Record<string, unknown>).archived === true
  ) {
    return NextResponse.json({
      success: true,
      message: "Perangkat sudah dihapus dari daftar aktif.",
    });
  }

  const now = Date.now();

  try {
    // Preserve the pond assignment and telemetry events for historical FR-1
    // views, while hiding the device from active lists and revoking its token.
    await writeDevicePresence(existing.deviceCode, {
      status: false,
      lastSeenAt: existing.lastSeenAt?.getTime() ?? 0,
      receivedAt: now,
      source: "ADMIN",
      offlineReason: "DEVICE_REMOVED",
    });

    await prisma.$transaction(async (tx) => {
      await tx.device.update({
        where: { id },
        data: {
          isActive: false,
          isOnline: false,
          apiTokenHash: null,
          tokenId: null,
          metadata: withDeviceArchivedMetadata(
            existing.metadata,
            auth.context.user.id,
            new Date(now)
          ) as never,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "DELETE_DEVICE",
          entityType: "DEVICE",
          entityId: id,
          beforeData: {
            name: existing.name,
            deviceCode: existing.deviceCode,
            type: existing.type,
            pondId: existing.pondId,
            isActive: existing.isActive,
            isOnline: existing.isOnline,
          },
          afterData: {
            archived: true,
            tokenRevoked: true,
            pondId: existing.pondId,
            isActive: false,
            isOnline: false,
          },
        },
      });
    });

    return NextResponse.json({
      success: true,
      message:
        "Perangkat berhasil dihapus dari daftar aktif. Token IoT dinonaktifkan, sedangkan assignment dan riwayat telemetry tetap dipertahankan untuk histori kolam.",
    });
  } catch (error) {
    console.error("DELETE_DEVICE", error);
    return apiError(
      "Gagal menghapus perangkat. Periksa koneksi Firebase dan MySQL.",
      503
    );
  }
}
