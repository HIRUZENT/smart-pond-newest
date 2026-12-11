import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-response";
import {
  createDeviceApiToken,
  hashDeviceApiToken,
  isValidDeviceCode,
  verifyRegistrationSecret,
} from "@/lib/iot/device-auth";
import {
  IOT_HEARTBEAT_INTERVAL_MS,
  IOT_HEARTBEAT_TIMEOUT_MS,
  IOT_COMMAND_POLL_INTERVAL_MS,
} from "@/lib/iot/firebase-admin";
import { isDeviceArchived } from "@/lib/iot/device-archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Used for initial onboarding of legacy devices or recovery when a device token is lost.
// Protect this endpoint with the registration bootstrap secret.
export async function POST(request: NextRequest) {
  if (!process.env.IOT_REGISTRATION_SECRET || !verifyRegistrationSecret(request)) {
    return apiError("Kunci registrasi perangkat tidak valid.", 401);
  }

  const body = await request.json().catch(() => null);
  const deviceCode = String(body?.deviceCode ?? "").trim();
  if (!isValidDeviceCode(deviceCode)) {
    return apiError("deviceCode tidak valid.", 400);
  }

  const device = await prisma.device.findUnique({
    where: { deviceCode },
    select: { id: true, deviceCode: true, isActive: true, metadata: true },
  });
  if (!device) return apiError("Perangkat belum terdaftar di MySQL.", 404);
  if (!device.isActive || isDeviceArchived(device.metadata)) {
    return apiError("Perangkat sudah dinonaktifkan atau dihapus dari daftar aktif.", 410);
  }

  const deviceToken = createDeviceApiToken();
  await prisma.device.update({
    where: { id: device.id },
    data: { apiTokenHash: hashDeviceApiToken(deviceToken) },
  });

  return NextResponse.json({
    success: true,
    message: "Token perangkat berhasil diterbitkan ulang.",
    deviceCode,
    deviceToken,
    statusEndpoint: "/api/iot/devices/status",
    telemetryEndpoint: "/api/iot/telemetry",
    heartbeatIntervalSeconds: Math.round(IOT_HEARTBEAT_INTERVAL_MS / 1000),
    commandPollingIntervalSeconds: Math.round(IOT_COMMAND_POLL_INTERVAL_MS / 1000),
    offlineTimeoutSeconds: Math.round(IOT_HEARTBEAT_TIMEOUT_MS / 1000),
  });
}
