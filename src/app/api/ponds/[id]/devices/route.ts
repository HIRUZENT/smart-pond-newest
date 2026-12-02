import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { isDevicePresenceOnline, readDevicePresence, updateDeviceAssignment } from "@/lib/iot/firebase-admin";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id: pondId } = await params;
  const body = await request.json().catch(() => null);
  const deviceId = typeof body?.deviceId === "string" ? body.deviceId.trim() : "";

  if (!deviceId) return apiError("Pilih perangkat yang sudah terdaftar.", 400);

  const pond = await prisma.pond.findUnique({
    where: { id: pondId },
    select: { id: true, name: true, isActive: true },
  });
  if (!pond || !pond.isActive) return apiError("Kolam tidak ditemukan atau tidak aktif.", 404);

  const device = await prisma.device.findUnique({
    where: { id: deviceId },
    select: { id: true, name: true, deviceCode: true, type: true, pondId: true, isActive: true, isOnline: true },
  });
  if (!device) return apiError("Perangkat tidak ditemukan.", 404);
  if (!device.isActive) return apiError("Perangkat sedang dinonaktifkan.", 409);
  if (device.pondId) return apiError("Perangkat sudah terhubung dengan kolam lain.", 409);

  try {
    // Write RTDB assignment first; revert it if the MySQL transaction fails.
    await updateDeviceAssignment(device.deviceCode, pondId);
    const updated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.device.updateMany({
        where: { id: deviceId, pondId: null },
        data: { pondId },
      });
      if (claimed.count !== 1) throw new Error("DEVICE_ALREADY_ASSIGNED");

      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "ASSIGN_DEVICE_TO_POND",
          entityType: "DEVICE",
          entityId: deviceId,
          afterData: { pondId, deviceCode: device.deviceCode, type: device.type },
        },
      });

      return tx.device.findUniqueOrThrow({
        where: { id: deviceId },
        select: {
          id: true,
          pondId: true,
          name: true,
          deviceCode: true,
          type: true,
          isActive: true,
          isOnline: true,
          lastSeenAt: true,
          feederDoseGramsPerThrow: true,
        },
      });
    });

    const presence = await readDevicePresence(updated.deviceCode).catch(() => null);
    return NextResponse.json({
      success: true,
      message: "Perangkat berhasil dihubungkan ke kolam.",
      data: {
        ...updated,
        isOnline: presence ? isDevicePresenceOnline(presence) : false,
        lastSeenAt: presence?.lastSeenAt
          ? new Date(presence.lastSeenAt).toISOString()
          : null,
        feederDoseGramsPerThrow: updated.feederDoseGramsPerThrow?.toString() ?? null,
      },
    }, { status: 201 });
  } catch (error) {
    await updateDeviceAssignment(device.deviceCode, null).catch(() => undefined);
    console.error("ASSIGN_DEVICE_TO_POND", error);
    if (error instanceof Error && error.message === "DEVICE_ALREADY_ASSIGNED") {
      return apiError("Perangkat sudah dihubungkan ke kolam lain.", 409);
    }
    return apiError("Gagal menghubungkan perangkat. Periksa koneksi Firebase dan MySQL.", 503);
  }
}
