
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-response";
import {
    createReminderRecipients,
} from "@/lib/reminder-notifications";

import {
    sendPushToUsers,
    type WebPushPayload,
} from "@/lib/web-push";
type SensorKey = "ph" | "temperature" | "tds";
type SensorParameter = "PH" | "TEMPERATURE" | "TDS";
type SensorUnit = "pH" | "°C" | "mg/L";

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

type WaterQualityRecord =
    | ValidWaterQualityRecord
    | {
        invalid: SensorKey;
    };

const params: readonly SensorConfig[] = [
    { key: "ph", parameter: "PH", unit: "pH" },
    { key: "temperature", parameter: "TEMPERATURE", unit: "°C" },
    { key: "tds", parameter: "TDS", unit: "mg/L" },
];

export async function POST(request: NextRequest) {
    const expected = process.env.IOT_INGEST_TOKEN;
    const supplied = request.headers.get("x-iot-token");

    if (!expected || !supplied || supplied !== expected) {
        return apiError("Perangkat tidak terautentikasi.", 401);
    }

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
        return apiError("Payload tidak valid.");
    }

    const deviceCode = String(body.deviceCode ?? "");
    const pondCode = String(body.pondCode ?? "");
    const eventId = String(body.eventId ?? "");
    const measuredAt = new Date(body.measuredAt);

    if (
        !deviceCode ||
        !pondCode ||
        !eventId ||
        Number.isNaN(measuredAt.getTime())
    ) {
        return apiError(
            "deviceCode, pondCode, eventId, dan measuredAt wajib diisi."
        );
    }

    const device = await prisma.device.findUnique({
        where: { deviceCode },
        include: { pond: true },
    });

    if (!device || !device.isActive || !device.pond.isActive) {
        return apiError(
            "Perangkat atau kolam tidak aktif/tidak ditemukan.",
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
        return apiError("Perangkat bukan sensor.", 400);
    }

    const readings = body.readings ?? {};

    // Konversi pembacaan sensor dengan tipe eksplisit.
    const records: WaterQualityRecord[] = [];

    for (const { key, parameter, unit } of params) {
        const raw = readings[key];

        if (raw === undefined || raw === null) {
            continue;
        }

        const value = Number(raw);

        if (!Number.isFinite(value)) {
            records.push({ invalid: key });
            continue;
        }

        records.push({
            key,
            parameter,
            unit,
            value,
        });
    }

    // Validasi pembacaan sensor.
    if (records.some((record) => "invalid" in record)) {
        return apiError("Nilai sensor harus berupa angka.");
    }

    const validRecords = records.filter(
        (record): record is ValidWaterQualityRecord =>
            !("invalid" in record)
    );

    if (!validRecords.length) {
        return apiError(
            "Minimal satu parameter pembacaan harus tersedia."
        );
    }

    try {
        const transactionResult = await prisma.$transaction(
            async (tx) => {
                const result = [];

                const pushJobs: Array<{
                    userIds: string[];
                    payload: WebPushPayload;
                }> = [];

                for (const record of validRecords) {
                    const reading = await tx.waterQualityReading.upsert({
                        where: {
                            externalEventId: `${eventId}:${record.parameter}`,
                        },
                        create: {
                            pondId: device.pondId,
                            deviceId: device.id,
                            parameter: record.parameter,
                            value: record.value,
                            unit: record.unit,
                            measuredAt,
                            externalEventId: `${eventId}:${record.parameter}`,
                            rawPayload: body,
                        },
                        update: {},
                    });

                    result.push(reading);
                }

                // Update waktu terakhir perangkat mengirim data.
                await tx.device.update({
                    where: { id: device.id },
                    data: { lastSeenAt: new Date() },
                });

                for (const reading of result) {
                    const readingValue = Number(reading.value);

                    const rules = await tx.reminderRule.findMany({
                        where: {
                            isActive: true,
                            triggerType: "WATER_QUALITY",
                            pondId: device.pondId,
                            parameter: reading.parameter,
                        },
                    });

                    for (const rule of rules) {
                        const below =
                            rule.minimumValue !== null &&
                            readingValue < Number(rule.minimumValue);

                        const above =
                            rule.maximumValue !== null &&
                            readingValue > Number(rule.maximumValue);

                        if (!below && !above) {
                            continue;
                        }

                        const eventKey = `${rule.id}:${reading.id}`;

                        const event = await tx.reminderEvent.upsert({
                            where: { eventKey },

                            create: {
                                eventKey,
                                ruleId: rule.id,
                                triggerType: "WATER_QUALITY",
                                pondId: device.pondId,
                                sourceWaterReadingId: reading.id,
                                parameter: reading.parameter,
                                observedValue: reading.value,
                                minimumValueSnapshot: rule.minimumValue,
                                maximumValueSnapshot: rule.maximumValue,
                                actionModeSnapshot: rule.actionMode,
                                instructionSnapshot: rule.instruction,
                                assignedToNameSnapshot: null,
                                reason: `${reading.parameter} berada di luar batas aturan "${rule.name}" (nilai ${readingValue} ${reading.unit}).`,
                                occurredAt: reading.measuredAt,
                            },

                            update: {},
                        });

                        // Buat penerima berdasarkan petugas yang ditugaskan.
                        const newRecipientIds = await createReminderRecipients(
                            tx,
                            event.id,
                            {
                                assignedToId: rule.assignedToId,
                                createdById: rule.createdById,
                            }
                        );

                        // Jadwalkan pengiriman Web Push setelah transaksi selesai.
                        if (newRecipientIds.length > 0) {
                            pushJobs.push({
                                userIds: newRecipientIds,
                                payload: {
                                    title: "SMART-POND - Pengingat Kualitas Air",
                                    body: event.reason.slice(0, 180),
                                    url: "/notifications",
                                    tag: `reminder-${event.id}`,
                                },
                            });
                        }
                    }
                }
                return {
                    saved: result,
                    pushJobs,
                };
            });
        const saved = transactionResult.saved;

        // Pengiriman dilakukan di luar transaksi database.
        // Kegagalan push tidak boleh menggagalkan penyimpanan sensor.
        for (const job of transactionResult.pushJobs) {
            try {
                const result = await sendPushToUsers(
                    job.userIds,
                    job.payload
                );

                console.log("WEB_PUSH_RESULT", result);
            } catch (error) {
                console.error("WEB_PUSH_DISPATCH", error);
            }
        }

        return NextResponse.json(
            {
                success: true,
                accepted: saved.length,
                data: saved,
            },
            { status: 201 }
        );
        return NextResponse.json(
            {
                success: true,
                accepted: saved.length,
                data: saved,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("IOT_INGEST", error);

        return apiError(
            "Gagal menyimpan pembacaan sensor.",
            500
        );
    }
}
