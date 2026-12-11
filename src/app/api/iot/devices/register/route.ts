import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";
import {
  createDeviceApiToken,
  hashDeviceApiToken,
  isValidDeviceCode,
  verifyRegistrationSecret,
} from "@/lib/iot/device-auth";
import {
  IOT_HEARTBEAT_INTERVAL_MS,
  IOT_HEARTBEAT_TIMEOUT_MS,
  IOT_WATCHDOG_INTERVAL_MS,
  IOT_COMMAND_POLL_INTERVAL_MS,
  writeDeviceRegistration,
} from "@/lib/iot/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!process.env.IOT_REGISTRATION_SECRET) {
    return apiError("IOT_REGISTRATION_SECRET belum dikonfigurasi.", 503);
  }

  if (!verifyRegistrationSecret(request)) {
    return apiError("Kunci registrasi perangkat tidak valid.", 401);
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return apiError("Payload JSON tidak valid.", 400);
  }

  const deviceCode = String(body.deviceCode ?? "").trim();
  const type = body.type;
  const name = String(body.name ?? (type === "FEEDER" ? "Auto Feeder" : "Sensor")).trim();

  if (!isValidDeviceCode(deviceCode)) {
    return apiError("deviceCode wajib 3–64 karakter dan hanya boleh berisi huruf, angka, tanda minus, atau underscore.", 400);
  }
  if (type !== "SENSOR" && type !== "FEEDER") {
    return apiError("type harus SENSOR atau FEEDER.", 400);
  }
  if (!name || name.length > 100) {
    return apiError("Nama perangkat wajib diisi dan maksimal 100 karakter.", 400);
  }

  const existing = await prisma.device.findUnique({
    where: { deviceCode },
    select: { id: true, pondId: true },
  });
  if (existing) {
    return apiError(
      existing.pondId
        ? "Perangkat ini sudah terdaftar dan telah dihubungkan ke kolam."
        : "Perangkat ini sudah terdaftar. Gunakan token perangkat yang telah diterbitkan.",
      409
    );
  }


  const deviceToken = createDeviceApiToken();
  const tokenHash = hashDeviceApiToken(deviceToken);
  const registeredAt = Date.now();

  let deviceId: string | null = null;
  let responseDevice: {
    id: string;
    deviceCode: string;
    name: string;
    type: "SENSOR" | "FEEDER";
    isActive: boolean;
    isOnline: boolean;
    createdAt: Date;
  } | null = null;

  try {
    const device = await prisma.device.create({
      data: {
        pondId: null,
        name,
        deviceCode,
        type,
        apiTokenHash: tokenHash,
        isActive: true,
        isOnline: false,
        metadata:
          body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
            ? body.metadata
            : undefined,
      },
      select: {
        id: true,
        deviceCode: true,
        name: true,
        type: true,
        isActive: true,
        isOnline: true,
        createdAt: true,
      },
    });

    deviceId = device.id;
    responseDevice = device;

    await writeDeviceRegistration({
      deviceCode,
      name,
      type,
      registeredAt,
    });
  } catch (error) {
    if (deviceId) {
      await prisma.device.delete({ where: { id: deviceId } }).catch(() => undefined);
    }
    if (isPrismaUniqueError(error)) {
      return apiError("deviceCode sudah terdaftar.", 409);
    }
    console.error("IOT_DEVICE_REGISTRATION_ERROR", error);
    return apiError("Registrasi gagal. Periksa koneksi MySQL dan Firebase Realtime Database.", 503);
  }

  if (!responseDevice) {
    return apiError("Registrasi perangkat tidak menghasilkan data.", 500);
  }

  return NextResponse.json(
    {
      success: true,
      message: "Perangkat berhasil diregistrasikan.",
      data: responseDevice,
      credentials: {
        deviceToken,
        statusEndpoint: "/api/iot/devices/status",
        telemetryEndpoint: "/api/iot/telemetry",
        feederCommandsEndpoint: "/api/iot/feeder/commands?deviceCode=" + encodeURIComponent(deviceCode),
        feederExecutionResultEndpoint: "/api/iot/feeder/executions/result",
        heartbeatIntervalSeconds: Math.round(IOT_HEARTBEAT_INTERVAL_MS / 1000),
        commandPollingIntervalSeconds: Math.round(IOT_COMMAND_POLL_INTERVAL_MS / 1000),
        watchdogCheckIntervalSeconds: Math.round(IOT_WATCHDOG_INTERVAL_MS / 1000),
        offlineTimeoutSeconds: Math.round(IOT_HEARTBEAT_TIMEOUT_MS / 1000),
      },
      warning: "Simpan deviceToken di memori aman perangkat. Token hanya dikirim satu kali pada saat registrasi.",
    },
    { status: 201 }
  );
}
