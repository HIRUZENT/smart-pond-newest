import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { updateDeviceAssignment, writeDevicePresence } from "@/lib/iot/firebase-admin";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; deviceId: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) {
    return auth.response;
  }
  const { id: pondId, deviceId } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return apiError("Payload tidak valid.", 400);
  }
  if (typeof body.isActive !== "boolean") {
    return apiError("isActive harus berupa boolean.", 400);
  }

  const existing = await prisma.device.findFirst({
    where: { id: deviceId, pondId },
    select: { id: true, deviceCode: true, isActive: true, isOnline: true, lastSeenAt: true },
  });
  if (!existing) return apiError("Perangkat tidak ditemukan pada kolam ini.", 404);

  const updated = await prisma.device.update({
    where: { id: deviceId },
    data: {
      isActive: body.isActive,
      ...(body.isActive ? {} : { isOnline: false }),
    },
    select: {
      id: true,
      pondId: true,
      name: true,
      deviceCode: true,
      type: true,
      isActive: true,
      isOnline: true,
      lastSeenAt: true,
    },
  });

  if (!body.isActive) {
    await writeDevicePresence(existing.deviceCode, {
      status: false,
      lastSeenAt: existing.lastSeenAt?.getTime() ?? 0,
      receivedAt: Date.now(),
      source: "ADMIN",
    }).catch((error) => console.error("DEVICE_DISABLE_RTDB_SYNC", error));
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.context.user.id,
      action: body.isActive ? "ENABLE_DEVICE" : "DISABLE_DEVICE",
      entityType: "DEVICE",
      entityId: deviceId,
      beforeData: { isActive: existing.isActive, isOnline: existing.isOnline },
      afterData: { isActive: updated.isActive, isOnline: updated.isOnline },
    },
  });

  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id: pondId, deviceId } = await params;
  const device = await prisma.device.findFirst({
    where: { id: deviceId, pondId },
    select: { id: true, deviceCode: true, pondId: true },
  });
  if (!device) return apiError("Perangkat tidak ditemukan pada kolam ini.", 404);

  try {
    await updateDeviceAssignment(device.deviceCode, null);
    await prisma.$transaction(async (tx) => {
      await tx.device.update({
        where: { id: deviceId },
        data: { pondId: null },
      });
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "UNASSIGN_DEVICE_FROM_POND",
          entityType: "DEVICE",
          entityId: deviceId,
          beforeData: { pondId },
          afterData: { assigned: false },
        },
      });
    });
    return NextResponse.json({ success: true, message: "Perangkat dilepaskan dari kolam. Data registrasi perangkat tetap tersimpan." });
  } catch (error) {
    await updateDeviceAssignment(device.deviceCode, pondId).catch(() => undefined);
    console.error("UNASSIGN_DEVICE_FROM_POND", error);
    return apiError("Gagal melepaskan perangkat dari kolam.", 503);
  }
}
