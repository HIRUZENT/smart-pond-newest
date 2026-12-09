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

import {
  sendPushToUsers,
} from "@/lib/web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SensorKey =
  | "ph"
  | "temperature"
  | "tds";

type SensorParameter =
  | "PH"
  | "TEMPERATURE"
  | "TDS";

type SensorUnit =
  | "pH"
  | "°C"
  | "mg/L";

type SensorConfig = {
  key: SensorKey;
  parameter: SensorParameter;
  unit: SensorUnit;
};

type ValidWaterQualityRecord = {
  key: SensorKey;
  parameter: SensorParameter;
  unit: SensorUnit;
  value: number;
};

const params: readonly SensorConfig[] = [
  {
    key: "ph",
    parameter: "PH",
    unit: "pH",
  },
  {
    key: "temperature",
    parameter: "TEMPERATURE",
    unit: "°C",
  },
  {
    key: "tds",
    parameter: "TDS",
    unit: "mg/L",
  },
];

export async function POST(request: NextRequest) {
  // ============================================
  // 2. VALIDASI PAYLOAD
  // ============================================

  const body = await request.json().catch(() => null);

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return apiError("Payload tidak valid.");
  }

  const deviceCode = String(
    body.deviceCode ?? ""
  ).trim();

  const pondCode = String(
    body.pondCode ?? ""
  ).trim();

  const eventId = String(
    body.eventId ?? ""
  ).trim();

  const measuredAt = new Date(
    body.measuredAt
  );

  if (
    !deviceCode ||
    !pondCode ||
    !eventId ||
    eventId.length > 150 ||
    Number.isNaN(measuredAt.getTime())
  ) {
    return apiError(
      "deviceCode, pondCode, eventId, dan measuredAt wajib valid."
    );
  }

  // ============================================
  // 3. CARI PERANGKAT
  // ============================================

  const device = await prisma.device.findUnique({
    where: {
      deviceCode,
    },

    include: {
      pond: true,
    },
  });

  if (!device || !verifyDeviceApiToken(request, device.apiTokenHash)) {
    return apiError("Autentikasi perangkat gagal.", 401);
  }

  if (!device.isActive || !device.pondId || !device.pond || !device.pond.isActive) {
    return apiError(
      "Perangkat belum diaktifkan, belum terhubung ke kolam, atau kolam tidak aktif.",
      404
    );
  }

  if (
    device.pond.id !== pondCode &&
    device.pond.name !== pondCode
  ) {
    return apiError(
      "Perangkat tidak terhubung dengan kolam yang dikirim.",
      409
    );
  }

  if (device.type !== "SENSOR") {
    return apiError(
      "Perangkat bukan sensor.",
      400
    );
  }

  const assignedPondId = device.pondId;

  // ============================================
  // 4. VALIDASI DATA SENSOR
  // ============================================

  const readings =
    body.readings &&
    typeof body.readings === "object" &&
    !Array.isArray(body.readings)
      ? body.readings
      : {};

  const records: ValidWaterQualityRecord[] = [];

  for (const config of params) {
    const raw = readings[config.key];

    if (raw === undefined || raw === null) {
      continue;
    }

    if (
      typeof raw !== "number" &&
      typeof raw !== "string"
    ) {
      return apiError(
        `Nilai ${config.key} tidak valid.`
      );
    }

    if (
      typeof raw === "string" &&
      raw.trim() === ""
    ) {
      return apiError(
        `Nilai ${config.key} tidak boleh kosong.`
      );
    }

    const value = Number(raw);

    if (!Number.isFinite(value)) {
      return apiError(
        `Nilai ${config.key} harus berupa angka.`
      );
    }

    records.push({
      key: config.key,
      parameter: config.parameter,
      unit: config.unit,
      value,
    });
  }

  if (!records.length) {
    return apiError(
      "Minimal satu parameter pembacaan harus tersedia."
    );
  }

  // ============================================
  // 5. SIMPAN TELEMETRY KE FIREBASE TERLEBIH DAHULU
  // ============================================

  const stableEventIds = Object.fromEntries(records.map((record) => [
    record.parameter,
    `iot:${createHash("sha256").update(`${deviceCode}:${eventId}:${record.parameter}`).digest("hex")}`,
  ]));

  try {
    await recordDeviceHeartbeat(
      device.deviceCode,
      "TELEMETRY_API",
      Object.fromEntries(records.map((record) => [record.parameter, record.value])),
      measuredAt.getTime(),
      Object.values(stableEventIds).sort().join("|"),
      Object.fromEntries(records.map((record) => [
        record.parameter,
        { measuredAt: measuredAt.getTime(), unit: record.unit },
      ])),
    );
  } catch (firebaseError) {
    console.error("IOT_FIREBASE_TELEMETRY_WRITE_ERROR", firebaseError);
    return apiError("Firebase Realtime Database tidak dapat menerima telemetry. Perangkat dapat mencoba mengirim ulang event yang sama.", 503);
  }

  // ============================================
  // 6. SIMPAN DATA DAN EVALUASI PENGINGAT KE MYSQL
  // ============================================

  try {
    const transactionResult = await prisma.$transaction(
      async (tx) => {
        const saved: unknown[] = [];

        const pushJobs: ReminderPushJob[] = [];

        for (const record of records) {
          const externalEventId = stableEventIds[record.parameter];

          // Periksa apakah data sudah pernah diterima.
          const existing =
            await tx.waterQualityReading.findUnique({
              where: {
                externalEventId,
              },

              select: {
                id: true,
              },
            });

          // Simpan pembacaan sensor.
          const reading =
            await tx.waterQualityReading.upsert({
              where: {
                externalEventId,
              },

              create: {
                pondId: assignedPondId,

                deviceId: device.id,

                parameter: record.parameter,

                value: record.value,

                unit: record.unit,

                measuredAt,

                externalEventId,

                rawPayload: body,
              },

              update: {},
            });

          saved.push(reading);

          // ======================================
          // 6. EVALUASI HANYA DATA BARU
          // ======================================

          if (existing) {
            continue;
          }

          const jobs =
            await evaluateReminderRulesForReading(
              tx,
              {
                source: "WATER_QUALITY",

                id: reading.id,

                pondId: assignedPondId,

                deviceId: device.id,

                parameter: record.parameter,

                value: Number(reading.value),

                unit: reading.unit,

                measuredAt: reading.measuredAt,
              }
            );

          pushJobs.push(...jobs);
        }

        // Perbarui status komunikasi perangkat.
        await tx.device.update({
          where: {
            id: device.id,
          },

          data: {
            lastSeenAt: new Date(),
            isOnline: true,
          },
        });

        return {
          saved,
          pushJobs,
        };
      }
    );

    // Firebase has already accepted the batch before MySQL was committed.
    const firebaseSynced = true;
    const firebaseSyncWarning: string | null = null;
    await dispatchPendingFeederExecutions().catch((error) => {
      console.error("FEEDER_DISPATCH_AFTER_WATER_QUALITY_ERROR", error);
    });

    // ==========================================
    // 8. KIRIM WEB PUSH DI LUAR TRANSAKSI
    // ==========================================

    let pushSent = 0;
    let pushFailed = 0;

    for (const job of transactionResult.pushJobs) {
      try {
        const result = await sendPushToUsers(
          job.userIds,
          job.payload
        );

        pushSent += result.sent;
        pushFailed += result.failed;

        console.log(
          "REMINDER_PUSH_RESULT",
          {
            userIds: job.userIds,
            result,
          }
        );
      } catch (error) {
        pushFailed += job.userIds.length;

        console.error(
          "REMINDER_PUSH_ERROR",
          error
        );
      }
    }

    // ==========================================
    // 8. RESPONSE
    // ==========================================

    return NextResponse.json(
      {
        success: true,

        message: firebaseSynced
          ? "Data sensor berhasil diterima."
          : "Data sensor dan evaluasi pengingat berhasil diproses; sinkronisasi Firebase perlu diperiksa.",

        firebase: {
          synced: firebaseSynced,
          warning: firebaseSyncWarning,
        },

        accepted:
          transactionResult.saved.length,

        notifications: {
          jobs: transactionResult.pushJobs.length,
          sent: pushSent,
          failed: pushFailed,
        },

        data: transactionResult.saved,
      },
      {
        status: 201,
      }
    );
  } catch (error) {
    console.error(
      "IOT_INGEST_ERROR",
      error
    );

    return apiError(
      "Gagal menyimpan pembacaan sensor.",
      500
    );
  }
}