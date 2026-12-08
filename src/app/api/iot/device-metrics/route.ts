import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-response";
import { verifyDeviceApiToken } from "@/lib/iot/device-auth";
import { recordDeviceHeartbeat } from "@/lib/iot/firebase-admin";
import { dispatchPendingFeederExecutions } from "@/lib/iot/feeder-executions";
import {
  evaluateReminderRulesForReading,
  type ReminderPushJob,
} from "@/lib/reminder-condition-evaluator";
import { sendPushToUsers } from "@/lib/web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_METRICS = new Set(["HOPPER_REMAINING_PERCENT", "HOPPER_REMAINING_KG"]);

type MetricInput = {
  metricKey: string;
  value: number;
  unit: string;
  measuredAt: Date;
  externalEventId: string;
};

/**
 * Feeder telemetry endpoint.
 * POST /api/iot/device-metrics
 * Authorization: Bearer <device API token>
 * {
 *   deviceCode,
 *   readings: [{ metricKey: "HOPPER_REMAINING_PERCENT", value: 35, unit: "%", measuredAt, externalEventId }]
 * Legacy HOPPER_REMAINING_KG is accepted for devices that still use the old contract.
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return apiError("Payload JSON tidak valid.", 400);
    }

    const payload = body as Record<string, unknown>;
    const deviceCode = String(payload.deviceCode ?? "").trim();
    if (!deviceCode) return apiError("deviceCode wajib diisi.", 400);
    if (!Array.isArray(payload.readings) || payload.readings.length < 1 || payload.readings.length > 20) {
      return apiError("readings harus berisi 1 sampai 20 data.", 400);
    }

    const device = await prisma.device.findUnique({
      where: { deviceCode },
      select: {
        id: true,
        deviceCode: true,
        type: true,
        pondId: true,
        isActive: true,
        apiTokenHash: true,
        pond: { select: { isActive: true } },
      },
    });
    if (!device || !verifyDeviceApiToken(request, device.apiTokenHash)) {
      return apiError("Autentikasi perangkat gagal.", 401);
    }
    if (!device.isActive || device.type !== "FEEDER" || !device.pondId || !device.pond?.isActive) {
      return apiError("Perangkat feeder belum aktif atau belum terhubung ke kolam aktif.", 409);
    }

    const readings: MetricInput[] = [];
    for (const [index, raw] of payload.readings.entries()) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return apiError(`Data metric ke-${index + 1} tidak valid.`, 400);
      }
      const item = raw as Record<string, unknown>;
      const metricKey = String(item.metricKey ?? "").toUpperCase();
      const value = Number(item.value);
      const expectedUnit = metricKey === "HOPPER_REMAINING_PERCENT" ? "%" : "kg";
      const unit = String(item.unit ?? expectedUnit).trim();
      const measuredAt = item.measuredAt ? new Date(String(item.measuredAt)) : new Date();

      if (!ALLOWED_METRICS.has(metricKey)) return apiError(`Metric ${metricKey || "(kosong)"} belum didukung.`, 400);
      if (item.value === null || item.value === undefined || item.value === "" || !Number.isFinite(value) || value < 0) {
        return apiError(`Nilai metric ke-${index + 1} harus berupa angka >= 0.`, 400);
      }
      if (metricKey === "HOPPER_REMAINING_PERCENT" && value > 100) {
        return apiError("HOPPER_REMAINING_PERCENT harus berada pada rentang 0 sampai 100%.", 400);
      }
      if (unit !== expectedUnit) return apiError(`${metricKey} harus menggunakan satuan ${expectedUnit}.`, 400);
      if (Number.isNaN(measuredAt.getTime())) return apiError(`Waktu metric ke-${index + 1} tidak valid.`, 400);
      const sourceEventId = item.externalEventId == null
        ? `${metricKey}:${measuredAt.toISOString()}`
        : String(item.externalEventId).trim();
      if (!sourceEventId || sourceEventId.length > 160) return apiError("externalEventId tidak valid atau terlalu panjang.", 400);

      const externalEventId = `iot:${createHash("sha256")
        .update(`${deviceCode}:${sourceEventId}:${metricKey}`)
        .digest("hex")}`;
      readings.push({ metricKey, value, unit, measuredAt, externalEventId });
    }

    const receivedAt = new Date();

    // Firebase is the live telemetry source. Stable event IDs make device
    // retries safe if the relational transaction below temporarily fails.
    try {
      await recordDeviceHeartbeat(
        device.deviceCode,
        "TELEMETRY_API",
        Object.fromEntries(readings.map((item) => [item.metricKey, item.value])),
        Math.max(...readings.map((item) => item.measuredAt.getTime())),
        readings.map((item) => item.externalEventId).sort().join("|"),
        Object.fromEntries(readings.map((item) => [
          item.metricKey,
          { measuredAt: item.measuredAt.getTime(), unit: item.unit },
        ])),
      );
    } catch (error) {
      console.error("FEEDER_FIREBASE_TELEMETRY_ERROR", error);
      return apiError("Firebase Realtime Database tidak dapat menerima telemetry. Perangkat dapat mencoba mengirim ulang event yang sama.", 503);
    }

    const result = await prisma.$transaction(async (tx) => {
      let saved = 0;
      let duplicateIgnored = 0;
      const pushJobs: ReminderPushJob[] = [];

      for (const reading of readings) {
        const created = await tx.deviceMetricReading.createMany({
          data: [{
            pondId: device.pondId!,
            deviceId: device.id,
            metricKey: reading.metricKey,
            value: reading.value,
            unit: reading.unit,
            measuredAt: reading.measuredAt,
            externalEventId: reading.externalEventId,
          }],
          skipDuplicates: true,
        });
        if (created.count === 0) {
          duplicateIgnored++;
          continue;
        }

        const stored = await tx.deviceMetricReading.findUnique({
          where: { externalEventId: reading.externalEventId },
        });
        if (!stored) throw new Error("Metric perangkat yang baru disimpan tidak ditemukan.");

        saved++;
        pushJobs.push(...await evaluateReminderRulesForReading(tx, {
          source: "DEVICE_TELEMETRY",
          id: stored.id,
          pondId: device.pondId!,
          deviceId: device.id,
          metricKey: stored.metricKey,
          value: Number(stored.value),
          unit: stored.unit,
          measuredAt: stored.measuredAt,
        }));
      }

      await tx.device.update({
        where: { id: device.id },
        data: { isOnline: true, lastSeenAt: receivedAt },
      });

      return { saved, duplicateIgnored, pushJobs };
    });

    const feederDispatch = await dispatchPendingFeederExecutions().catch((error) => {
      console.error("FEEDER_DISPATCH_AFTER_METRIC_ERROR", error);
      return { checked: 0, sent: 0, failed: 0, waiting: 0 };
    });

    let sent = 0;
    let failed = 0;
    for (const job of result.pushJobs) {
      try {
        const response = await sendPushToUsers(job.userIds, job.payload);
        sent += response.sent;
        failed += response.failed;
      } catch (error) {
        failed += job.userIds.length;
        console.error("FEEDER_METRIC_PUSH_ERROR", error);
      }
    }

    return NextResponse.json({
      success: true,
      message: "Telemetry Auto-Feeder berhasil diterima.",
      data: {
        deviceCode,
        deviceId: device.id,
        pondId: device.pondId,
        totalReceived: readings.length,
        totalSaved: result.saved,
        duplicateIgnored: result.duplicateIgnored,
        receivedAt: receivedAt.toISOString(),
      },
      notifications: { jobs: result.pushJobs.length, sent, failed },
      feederDispatch,
    }, { status: 201 });
  } catch (error) {
    console.error("IOT_DEVICE_METRIC_ERROR", error);
    return apiError("Gagal memproses telemetry perangkat.", 500);
  }
}
