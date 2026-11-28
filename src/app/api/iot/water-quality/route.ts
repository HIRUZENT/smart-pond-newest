import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-response";

const params = [
  { key: "ph", parameter: "PH", unit: "pH" },
  { key: "temperature", parameter: "TEMPERATURE", unit: "°C" },
  { key: "tds", parameter: "TDS", unit: "mg/L" },
] as const;

type SensorParameter = (typeof params)[number]["parameter"];
type SensorRecord = {
  key: (typeof params)[number]["key"];
  parameter: SensorParameter;
  unit: string;
  value: number;
};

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

  if (!deviceCode || !pondCode || !eventId || Number.isNaN(measuredAt.getTime())) {
    return apiError("deviceCode, pondCode, eventId, dan measuredAt wajib diisi.");
  }

  const device = await prisma.device.findUnique({
    where: { deviceCode },
    include: { pond: true },
  });

  if (!device || !device.isActive || !device.pond.isActive) {
    return apiError("Perangkat atau kolam tidak aktif/tidak ditemukan.", 404);
  }

  if (device.pond.id !== pondCode && device.pond.name !== pondCode) {
    return apiError("Perangkat tidak terhubung dengan kolam yang dikirim.", 409);
  }

  if (device.type !== "SENSOR") {
    return apiError("Perangkat bukan sensor.", 400);
  }

  const readings =
    body.readings && typeof body.readings === "object" ? body.readings : {};

  // Array diberi tipe eksplisit agar TypeScript tidak menyimpulkan
  // hasil flatMap sebagai union yang tidak kompatibel.
  const records: SensorRecord[] = [];

  for (const spec of params) {
    const raw = readings[spec.key];

    if (raw === undefined || raw === null || raw === "") {
      continue;
    }

    const value = Number(raw);

    if (!Number.isFinite(value)) {
      return apiError(`Nilai sensor ${spec.key} harus berupa angka.`);
    }

    records.push({
      key: spec.key,
      parameter: spec.parameter,
      unit: spec.unit,
      value,
    });
  }

  if (records.length === 0) {
    return apiError("Minimal satu parameter pembacaan harus tersedia.");
  }

  try {
    const saved = await prisma.$transaction(async (tx) => {
      const result = [];

      for (const record of records) {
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

      await tx.device.update({
        where: { id: device.id },
        data: { lastSeenAt: new Date() },
      });

      // FR-2: evaluasi aturan ambang kualitas air.
      const activePengelola = await tx.user.findMany({
        where: { isActive: true, role: "PENGELOLA" },
        select: { id: true },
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
          include: {
            assignedTo: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        });

        for (const rule of rules) {
          const below =
            rule.minimumValue !== null &&
            readingValue < Number(rule.minimumValue);

          const above =
            rule.maximumValue !== null &&
            readingValue > Number(rule.maximumValue);

          if (!below && !above) continue;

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

          const recipients = rule.assignedToId
            ? [{ id: rule.assignedToId }]
            : activePengelola;

          for (const recipient of recipients) {
            await tx.reminderRecipient.upsert({
              where: {
                eventId_userId: {
                  eventId: event.id,
                  userId: recipient.id,
                },
              },
              create: {
                eventId: event.id,
                userId: recipient.id,
              },
              update: {},
            });
          }
        }
      }

      return result;
    });

    return NextResponse.json(
      { success: true, accepted: saved.length, data: saved },
      { status: 201 }
    );
  } catch (error) {
    console.error("IOT_INGEST", error);
    return apiError("Gagal menyimpan pembacaan sensor.", 500);
  }
}
