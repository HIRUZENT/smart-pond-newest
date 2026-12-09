import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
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

// =====================================================
// TYPES
// =====================================================

type Parameter = "PH" | "TEMPERATURE" | "TDS";

type IncomingReading = {
  parameter: Parameter;
  value: number;
  unit: string;
  measuredAt: Date;
  externalEventId: string | null;
};

type SavedReadingForEvaluation = {
  id: string;
  parameter: Parameter;
  value: unknown;
  unit: string;
  measuredAt: Date;
};

// =====================================================
// KONFIGURASI SENSOR
// =====================================================

const ALLOWED_PARAMETERS: Parameter[] = [
  "PH",
  "TEMPERATURE",
  "TDS",
];

const DEFAULT_UNITS: Record<Parameter, string> = {
  PH: "pH",
  TEMPERATURE: "°C",
  TDS: "mg/L",
};

// =====================================================
// POST: MENERIMA DATA SENSOR IOT
// =====================================================

export async function POST(request: NextRequest) {
  try {
    // =========================================
    // 1. BACA REQUEST
    // =========================================

    const body = await request.json().catch(() => null);

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Format JSON tidak valid.",
        },
        { status: 400 }
      );
    }

    const payload = body as Record<string, unknown>;

    const deviceCode = String(
      payload.deviceCode ?? ""
    ).trim();

    if (!deviceCode) {
      return NextResponse.json(
        {
          success: false,
          message: "deviceCode wajib diisi.",
        },
        { status: 400 }
      );
    }

    const rawReadings = payload.readings;

    if (
      !Array.isArray(rawReadings) ||
      rawReadings.length === 0 ||
      rawReadings.length > 20
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Readings harus berisi 1 sampai 20 data.",
        },
        { status: 400 }
      );
    }

    // =========================================
    // 2. CARI PERANGKAT
    // =========================================

    const device = await prisma.device.findUnique({
      where: {
        deviceCode,
      },

      select: {
        id: true,
        deviceCode: true,
        pondId: true,
        type: true,
        isActive: true,
        apiTokenHash: true,

        pond: {
          select: {
            isActive: true,
          },
        },
      },
    });

    if (!device || !verifyDeviceApiToken(request, device.apiTokenHash)) {
      return NextResponse.json(
        { success: false, message: "Autentikasi perangkat gagal." },
        { status: 401 }
      );
    }

    if (
      !device.isActive ||
      device.type !== "SENSOR" ||
      !device.pondId ||
      !device.pond
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Perangkat sensor belum diaktifkan atau belum dihubungkan ke kolam.",
        },
        { status: 404 }
      );
    }

    if (!device.pond.isActive) {
      return NextResponse.json(
        {
          success: false,
          message: "Kolam perangkat sedang tidak aktif.",
        },
        { status: 409 }
      );
    }

    const assignedPondId = device.pondId;

    // =========================================
    // 3. VALIDASI DATA SENSOR
    // =========================================

    const readings: IncomingReading[] = [];

    for (
      let index = 0;
      index < rawReadings.length;
      index++
    ) {
      const raw = rawReadings[index];

      if (
        !raw ||
        typeof raw !== "object" ||
        Array.isArray(raw)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `Data sensor ke-${index + 1} tidak valid.`,
          },
          { status: 400 }
        );
      }

      const item = raw as Record<string, unknown>;

      const parameter = String(
        item.parameter ?? ""
      ).toUpperCase() as Parameter;

      if (!ALLOWED_PARAMETERS.includes(parameter)) {
        return NextResponse.json(
          {
            success: false,
            message: `Parameter sensor ke-${index + 1} tidak valid.`,
          },
          { status: 400 }
        );
      }

      if (
        item.value === null ||
        item.value === undefined ||
        item.value === ""
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `Nilai sensor ke-${index + 1} wajib diisi.`,
          },
          { status: 400 }
        );
      }

      const value = Number(item.value);

      if (
        !Number.isFinite(value) ||
        Math.abs(value) >= 100000000
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `Nilai sensor ke-${index + 1} tidak valid.`,
          },
          { status: 400 }
        );
      }

      const unit = String(
        item.unit ?? DEFAULT_UNITS[parameter]
      ).trim();

      if (!unit || unit.length > 20) {
        return NextResponse.json(
          {
            success: false,
            message: `Satuan sensor ke-${index + 1} tidak valid.`,
          },
          { status: 400 }
        );
      }

      const measuredAtValue =
        item.measuredAt ?? payload.measuredAt;

      const measuredAt = measuredAtValue
        ? new Date(String(measuredAtValue))
        : new Date();

      if (Number.isNaN(measuredAt.getTime())) {
        return NextResponse.json(
          {
            success: false,
            message: `Waktu pengukuran sensor ke-${index + 1} tidak valid.`,
          },
          { status: 400 }
        );
      }

      const sourceEventId = item.externalEventId == null
        ? `${parameter}:${measuredAt.toISOString()}`
        : String(item.externalEventId).trim();

      if (sourceEventId.length > 160) {
        return NextResponse.json(
          {
            success: false,
            message: `externalEventId sensor ke-${index + 1} terlalu panjang.`,
          },
          { status: 400 }
        );
      }

      // A globally unique, deterministic key makes device retries safe even
      // when firmware omits externalEventId. The same key is used by MySQL
      // idempotency and Firebase event history.
      const externalEventId = `iot:${createHash("sha256")
        .update(`${deviceCode}:${sourceEventId}:${parameter}`)
        .digest("hex")}`;

      readings.push({
        parameter,
        value,
        unit,
        measuredAt,
        externalEventId,
      });
    }

    // =========================================
    // 4. SIMPAN DATA DAN EVALUASI REMINDER
    // =========================================

    const receivedAt = new Date();

    // Firebase RTDB is the live telemetry source. Write it before MySQL so a
    // failed MySQL transaction can be retried by the device with the same
    // deterministic event IDs. The RTDB writer is idempotent and prevents old
    // packets from overwriting newer latest values.
    try {
      const latestReadings: Record<string, number> = {};
      for (const reading of readings) latestReadings[reading.parameter] = reading.value;
      await recordDeviceHeartbeat(
        device.deviceCode,
        "TELEMETRY_API",
        latestReadings,
        Math.max(...readings.map((item) => item.measuredAt.getTime())),
        readings.map((item) => item.externalEventId).sort().join("|"),
        Object.fromEntries(readings.map((item) => [
          item.parameter,
          { measuredAt: item.measuredAt.getTime(), unit: item.unit },
        ])),
      );
    } catch (firebaseError) {
      console.error("IOT_FIREBASE_TELEMETRY_WRITE_ERROR", firebaseError);
      return NextResponse.json(
        { success: false, message: "Firebase Realtime Database tidak dapat menerima telemetry. Perangkat dapat mencoba mengirim ulang data yang sama." },
        { status: 503 },
      );
    }

    const transactionResult = await prisma.$transaction(
      async (tx) => {
        let insertedCount = 0;
        let duplicateIgnored = 0;

        const pushJobs: ReminderPushJob[] = [];

        // Perbarui mirror status perangkat sebelum evaluator dijalankan.
        // Evaluasi juga menerima payload terbaru secara langsung, sehingga
        // trigger tidak bergantung pada urutan update status online.
        await tx.device.update({
          where: { id: device.id },
          data: {
            lastSeenAt: receivedAt,
            isOnline: true,
          },
        });

        // -------------------------------------
        // HELPER EVALUASI PEMBACAAN BARU
        // -------------------------------------

        const evaluateSavedReading = async (
          savedReading: SavedReadingForEvaluation
        ) => {
          const jobs =
            await evaluateReminderRulesForReading(
              tx,
              {
                source: "WATER_QUALITY",

                id: savedReading.id,

                pondId: assignedPondId,

                deviceId: device.id,

                parameter: savedReading.parameter,

                value: Number(savedReading.value),

                unit: savedReading.unit,

                measuredAt: savedReading.measuredAt,
              }
            );

          pushJobs.push(...jobs);
        };

        // -------------------------------------
        // PROSES SETIAP PEMBACAAN SENSOR
        // -------------------------------------

        for (const reading of readings) {
          const data = {
            pondId: assignedPondId,

            deviceId: device.id,

            parameter: reading.parameter,

            value: reading.value,

            unit: reading.unit,

            measuredAt: reading.measuredAt,

            externalEventId: reading.externalEventId,
          };

          // ===================================
          // JIKA MEMILIKI EXTERNAL EVENT ID
          // ===================================

          if (reading.externalEventId) {
            const created =
              await tx.waterQualityReading.createMany({
                data: [data],

                skipDuplicates: true,
              });

            // Data sudah pernah diterima.
            if (created.count === 0) {
              duplicateIgnored++;
              continue;
            }

            // Ambil data yang baru disimpan.
            const savedReading =
              await tx.waterQualityReading.findUnique({
                where: {
                  externalEventId:
                    reading.externalEventId,
                },
              });

            if (!savedReading) {
              throw new Error(
                "Pembacaan sensor yang baru disimpan tidak ditemukan."
              );
            }

            insertedCount++;

            // Evaluasi aturan hanya untuk data baru.
            await evaluateSavedReading(savedReading);

            continue;
          }

          // ===================================
          // JIKA TIDAK MEMILIKI EXTERNAL ID
          // ===================================

          const savedReading =
            await tx.waterQualityReading.create({
              data,
            });

          insertedCount++;

          await evaluateSavedReading(savedReading);
        }

        return {
          insertedCount,
          duplicateIgnored,
          pushJobs,
        };
      }
    );

    // Firebase was written before the MySQL transaction. If the transaction
    // above fails, the device receives an error and may safely retry because
    // every reading has a deterministic externalEventId.
    const feederDispatch = await dispatchPendingFeederExecutions().catch((error) => {
      console.error("FEEDER_DISPATCH_AFTER_TELEMETRY_ERROR", error);
      return { checked: 0, sent: 0, failed: 0, waiting: 0 };
    });
    const firebaseSynced = true;
    const firebaseSyncWarning: string | null = null;

    // =========================================
    // 6. KIRIM WEB PUSH SETELAH TRANSAKSI
    // =========================================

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
          "IOT_REMINDER_PUSH_RESULT",
          {
            userIds: job.userIds,
            result,
          }
        );
      } catch (error) {
        pushFailed += job.userIds.length;

        console.error(
          "IOT_REMINDER_PUSH_ERROR",
          {
            userIds: job.userIds,
            error,
          }
        );
      }
    }

    // =========================================
    // 6. RESPONSE
    // =========================================

    return NextResponse.json(
      {
        success: true,

        message: firebaseSynced
          ? "Data IoT berhasil diterima."
          : "Data IoT dan evaluasi pengingat berhasil diproses; sinkronisasi Firebase perlu diperiksa.",

        firebase: {
          synced: firebaseSynced,
          warning: firebaseSyncWarning,
        },

        data: {
          deviceCode: device.deviceCode,

          deviceId: device.id,

          pondId: assignedPondId,

          totalReceived: readings.length,

          totalSaved: transactionResult.insertedCount,

          duplicateIgnored:
            transactionResult.duplicateIgnored,

          receivedAt: receivedAt.toISOString(),
        },

        notifications: {
          jobs: transactionResult.pushJobs.length,
          sent: pushSent,
          failed: pushFailed,
        },
        feederDispatch,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error(
      "IOT TELEMETRY ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Gagal memproses data IoT.",
      },
      { status: 500 }
    );
  }
}