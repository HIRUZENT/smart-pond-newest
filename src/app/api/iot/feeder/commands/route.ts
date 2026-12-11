import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-response";
import { verifyDeviceApiToken } from "@/lib/iot/device-auth";
import { claimFeederCommands } from "@/lib/iot/feeder-executions";
import {
  IOT_COMMAND_POLL_INTERVAL_MS,
  recordDeviceHeartbeat,
} from "@/lib/iot/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Device polling endpoint.
 * GET /api/iot/feeder/commands?deviceCode=FEEDER-01
 * Authorization: Bearer <device API token>
 * Each returned command remains PENDING and receives a 60-second lease.
 * Completion is acknowledged only after the device reports its result.
 * Devices must persist and deduplicate executionId/idempotencyKey before
 * moving the feeder motor.
 */
export async function GET(request: NextRequest) {
  const deviceCode = request.nextUrl.searchParams.get("deviceCode")?.trim() ?? "";
  if (!deviceCode) return apiError("deviceCode wajib diisi.", 400);

  const device = await prisma.device.findUnique({
    where: { deviceCode },
    select: { id: true, deviceCode: true, type: true, isActive: true, apiTokenHash: true, lastSeenAt: true, pond: { select: { isActive: true } } },
  });
  if (!device || !verifyDeviceApiToken(request, device.apiTokenHash)) {
    return apiError("Autentikasi perangkat gagal.", 401);
  }
  if (!device.isActive || device.type !== "FEEDER" || !device.pond?.isActive) {
    return apiError("Perangkat feeder tidak aktif atau belum terhubung ke kolam aktif.", 403);
  }

  try {
    const heartbeatAt = new Date();
    await recordDeviceHeartbeat(deviceCode, "STATUS_API");
    if (!device.lastSeenAt || heartbeatAt.getTime() - device.lastSeenAt.getTime() >= 30_000 || !device.isActive) {
      await prisma.device.update({ where: { id: device.id }, data: { isOnline: true, lastSeenAt: heartbeatAt } });
    }
    const commands = await claimFeederCommands(deviceCode, 60_000);
    return NextResponse.json({
      success: true,
      deviceCode,
      commands,
      count: commands.length,
      pollIntervalSeconds: Math.round(IOT_COMMAND_POLL_INTERVAL_MS / 1000),
      polledAt: new Date().toISOString(),
    }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
  } catch (error) {
    console.error("FEEDER_COMMAND_POLL_ERROR", error);
    return apiError("Gagal mengambil antrean perintah feeder dari Firebase.", 503);
  }
}
