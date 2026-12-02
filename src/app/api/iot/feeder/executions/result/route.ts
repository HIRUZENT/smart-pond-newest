import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-response";
import { verifyDeviceApiToken } from "@/lib/iot/device-auth";
import { recordDeviceHeartbeat } from "@/lib/iot/firebase-admin";
import { applyFeederExecutionResult, syncFeederCommandResult } from "@/lib/iot/feeder-executions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Device callback endpoint.
 * POST /api/iot/feeder/executions/result
 * Authorization: Bearer <device API token>
 */
export async function POST(request: NextRequest) {
  const parsed: unknown = await request.json().catch(() => null);
  if (!isObject(parsed)) return apiError("Payload JSON tidak valid.", 400);

  const deviceCode = typeof parsed.deviceCode === "string" ? parsed.deviceCode.trim() : "";
  const executionId = typeof parsed.executionId === "string" ? parsed.executionId.trim() : "";
  const rawStatus = typeof parsed.status === "string" ? parsed.status.toUpperCase() : "";
  const rawCount = parsed.confirmedSuccessfulThrows ?? parsed.successfulThrows;
  const confirmedSuccessfulThrows = rawCount === null || rawCount === undefined || rawCount === ""
    ? null
    : Number(rawCount);

  if (!deviceCode || !executionId) return apiError("deviceCode dan executionId wajib diisi.", 400);
  if (!["SUCCEEDED", "SUCCESS", "PARTIAL", "FAILED", "ERROR", "UNKNOWN"].includes(rawStatus)) {
    return apiError("status hasil eksekusi tidak valid.", 400);
  }
  if (confirmedSuccessfulThrows !== null && (!Number.isInteger(confirmedSuccessfulThrows) || confirmedSuccessfulThrows < 0)) {
    return apiError("confirmedSuccessfulThrows harus berupa bilangan bulat >= 0.", 400);
  }

  const device = await prisma.device.findUnique({
    where: { deviceCode },
    select: { id: true, deviceCode: true, type: true, isActive: true, apiTokenHash: true },
  });
  if (!device || !verifyDeviceApiToken(request, device.apiTokenHash)) {
    return apiError("Autentikasi perangkat gagal.", 401);
  }
  if (device.type !== "FEEDER") {
    return apiError("Hanya perangkat Auto-Feeder yang dapat mengirim hasil eksekusi.", 403);
  }

  const status = rawStatus === "SUCCESS" ? "SUCCEEDED"
    : rawStatus === "ERROR" ? "FAILED"
      : rawStatus as "SUCCEEDED" | "PARTIAL" | "FAILED" | "UNKNOWN";
  const externalExecutionId = typeof parsed.externalExecutionId === "string"
    ? parsed.externalExecutionId.trim().slice(0, 100) || null
    : null;
  const errorCode = typeof parsed.errorCode === "string" ? parsed.errorCode.trim().slice(0, 100) || null : null;
  const errorMessage = typeof parsed.errorMessage === "string" ? parsed.errorMessage.trim().slice(0, 2000) || null : null;

  try {
    // A callback is also a valid heartbeat while the device remains active.
    // In-flight execution results are still accepted after an admin deactivates
    // the device, so an already-running motor action is not lost.
    if (device.isActive) {
      await recordDeviceHeartbeat(deviceCode, "TELEMETRY_API");
      await prisma.device.update({ where: { id: device.id }, data: { isOnline: true, lastSeenAt: new Date() } });
    }

    const result = await applyFeederExecutionResult({
      executionId,
      deviceId: device.id,
      status,
      confirmedSuccessfulThrows,
      externalExecutionId,
      errorCode,
      errorMessage,
      responsePayload: JSON.parse(JSON.stringify(parsed)),
    });

    await syncFeederCommandResult(
      deviceCode,
      executionId,
      result.status === "SUCCEEDED" ? "ACKNOWLEDGED" : result.status,
      {
        duplicate: result.duplicate,
        confirmedSuccessfulThrows,
        externalExecutionId,
        errorCode,
        errorMessage,
        executionStatus: result.status,
      },
    ).catch((error) => {
      // MySQL is the source of truth for the execution result. A failed RTDB
      // mirror is logged and can be repaired by a later callback retry.
      console.error("FEEDER_COMMAND_RESULT_RTDB_SYNC_ERROR", error);
    });

    return NextResponse.json({
      success: true,
      message: result.duplicate ? "Hasil eksekusi sudah pernah diterima." : "Hasil eksekusi Auto-Feeder berhasil dicatat.",
      executionId,
      status: result.status,
      duplicate: result.duplicate,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "EXECUTION_NOT_FOUND") return apiError("Eksekusi feeder tidak ditemukan.", 404);
    if (message === "DEVICE_MISMATCH") return apiError("Eksekusi ini bukan milik perangkat yang mengirim callback.", 403);
    if (message === "EXECUTION_ALREADY_FINALIZED") return apiError("Eksekusi sudah memiliki hasil final yang berbeda.", 409);
    if (message === "INVALID_CONFIRMED_THROWS") return apiError("Jumlah lemparan berhasil tidak boleh melebihi jumlah yang diminta.", 400);
    console.error("FEEDER_EXECUTION_RESULT_ERROR", error);
    return apiError("Gagal menyimpan hasil eksekusi Auto-Feeder.", 500);
  }
}
