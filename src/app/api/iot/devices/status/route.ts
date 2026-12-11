import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-response";
import { verifyDeviceApiToken } from "@/lib/iot/device-auth";
import {
  IOT_HEARTBEAT_INTERVAL_MS,
  IOT_HEARTBEAT_TIMEOUT_MS,
  IOT_COMMAND_POLL_INTERVAL_MS,
  writeDevicePresence,
} from "@/lib/iot/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return apiError("Payload JSON tidak valid.", 400);
  }

  const deviceCode = String(body.deviceCode ?? "").trim();
  const status = body.status;

  if (!deviceCode || typeof status !== "boolean") {
    return apiError("deviceCode dan status boolean wajib diisi.", 400);
  }

  const device = await prisma.device.findUnique({
    where: { deviceCode },
    select: {
      id: true,
      deviceCode: true,
      apiTokenHash: true,
      isActive: true,
    },
  });

  if (!device || !verifyDeviceApiToken(request, device.apiTokenHash)) {
    return apiError("Autentikasi perangkat gagal.", 401);
  }
  if (!device.isActive) {
    return apiError("Perangkat dinonaktifkan oleh administrator.", 403);
  }

  const now = Date.now();
  try {
    // Firebase RTDB menyimpan status live sebagai sumber komunikasi IoT.
    await writeDevicePresence(device.deviceCode, {
      status,
      lastSeenAt: now,
      receivedAt: now,
      source: "STATUS_API",
    });

    // MySQL menyimpan mirror status agar mudah dipakai oleh relasi dan laporan aplikasi.
    await prisma.device.update({
      where: { id: device.id },
      data: {
        isOnline: status,
        lastSeenAt: new Date(now),
      },
    });
  } catch (error) {
    console.error("IOT_DEVICE_STATUS_ERROR", error);
    return apiError("Status belum dapat disimpan ke Firebase/MySQL.", 503);
  }

  return NextResponse.json({
    success: true,
    deviceCode,
    status,
    receivedAt: new Date(now).toISOString(),
    heartbeatIntervalSeconds: Math.round(IOT_HEARTBEAT_INTERVAL_MS / 1000),
    commandPollingIntervalSeconds: Math.round(IOT_COMMAND_POLL_INTERVAL_MS / 1000),
    offlineTimeoutSeconds: Math.round(IOT_HEARTBEAT_TIMEOUT_MS / 1000),
  });
}
