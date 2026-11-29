
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Parameter = "PH" | "TEMPERATURE" | "TDS";

type IncomingReading = {
  parameter: Parameter;
  value: number;
  unit: string;
  measuredAt: Date;
  externalEventId: string | null;
};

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

export async function POST(request: NextRequest) {
  try {
    // =========================================
    // 1. BACA REQUEST
    // =========================================

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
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

    if (!Array.isArray(payload.readings) ||
        payload.readings.length === 0 ||
        payload.readings.length > 20) {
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
        pond: {
          select: {
            isActive: true,
          },
        },
      },
    });

    if (!device || !device.isActive || device.type !== "SENSOR") {
      return NextResponse.json(
        {
          success: false,
          message: "Perangkat sensor tidak ditemukan atau tidak aktif.",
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

    // =========================================
    // 3. VALIDASI DATA SENSOR
    // =========================================

    const readings: IncomingReading[] = [];

    for (let index = 0; index < payload.readings.length; index++) {
      const raw = payload.readings[index];

      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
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

      if (!Number.isFinite(value) || Math.abs(value) >= 100000000) {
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

      const externalEventId =
        item.externalEventId == null
          ? null
          : String(item.externalEventId).trim();

      if (externalEventId && externalEventId.length > 191) {
        return NextResponse.json(
          {
            success: false,
            message: `externalEventId sensor ke-${index + 1} terlalu panjang.`,
          },
          { status: 400 }
        );
      }

      readings.push({
        parameter,
        value,
        unit,
        measuredAt,
        externalEventId: externalEventId || null,
      });
    }

    // =========================================
    // 4. SIMPAN DATA KE DATABASE
    // =========================================

    const receivedAt = new Date();

    const insertedCount = await prisma.$transaction(
      async (tx) => {
        const result = await tx.waterQualityReading.createMany({
          data: readings.map((reading) => ({
            pondId: device.pondId,
            deviceId: device.id,
            parameter: reading.parameter,
            value: reading.value,
            unit: reading.unit,
            measuredAt: reading.measuredAt,
            externalEventId: reading.externalEventId,
          })),
          skipDuplicates: true,
        });

        // Update waktu terakhir perangkat mengirim data.
        await tx.device.update({
          where: {
            id: device.id,
          },
          data: {
            lastSeenAt: receivedAt,
          },
        });

        return result.count;
      }
    );

    // =========================================
    // 5. RESPONSE
    // =========================================

    return NextResponse.json(
      {
        success: true,
        message: "Data IoT berhasil diterima.",
        data: {
          deviceCode: device.deviceCode,
          deviceId: device.id,
          pondId: device.pondId,
          totalReceived: readings.length,
          totalSaved: insertedCount,
          duplicateIgnored: readings.length - insertedCount,
          receivedAt: receivedAt.toISOString(),
        },
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("IOT TELEMETRY ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal memproses data IoT.",
      },
      { status: 500 }
    );
  }
}
