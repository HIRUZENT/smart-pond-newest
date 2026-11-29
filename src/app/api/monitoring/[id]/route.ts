
import { NextRequest, NextResponse } from "next/server";

import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

// ======================================================
// TYPES
// ======================================================

type Parameter = "PH" | "TEMPERATURE" | "TDS";

type ParameterStatus =
  | "NORMAL"
  | "NEEDS_ATTENTION"
  | "NOT_CONFIGURED";

type Threshold = {
  minimum: number | null;
  maximum: number | null;
};

type ThresholdMap = Record<Parameter, Threshold>;

type LatestReading = {
  value: number;
  unit: string;
  measuredAt: string;
  deviceName: string | null;
} | null;

const parameters: Parameter[] = [
  "PH",
  "TEMPERATURE",
  "TDS",
];

// ======================================================
// HELPER FUNCTIONS
// ======================================================

function toNumber(
  value: { toString(): string } | null
): number | null {
  if (value === null) {
    return null;
  }

  const number = Number(value.toString());

  return Number.isFinite(number) ? number : null;
}

// ======================================================
// CREATE DEFAULT THRESHOLDS
// ======================================================

function createThresholds(): ThresholdMap {
  return {
    PH: {
      minimum: null,
      maximum: null,
    },

    TEMPERATURE: {
      minimum: null,
      maximum: null,
    },

    TDS: {
      minimum: null,
      maximum: null,
    },
  };
}

// ======================================================
// GET CURRENT JAKARTA DATE
// ======================================================

function getJakartaDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// ======================================================
// DATE VALIDATION
// ======================================================

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value
    .split("-")
    .map(Number);

  const date = new Date(
    Date.UTC(year, month - 1, day)
  );

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// ======================================================
// GET MONITORING DETAIL
// ======================================================

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // ==================================================
    // 1. AUTHENTICATION
    // ==================================================

    const context = await getAuthContext();

    if (!context) {
      return NextResponse.json(
        {
          success: false,
          message: "Silakan login terlebih dahulu.",
        },
        { status: 401 }
      );
    }

    if (context.user.mustChangePassword) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Anda harus mengganti password terlebih dahulu.",
        },
        { status: 403 }
      );
    }

    if (
      context.user.role !== "ADMIN" &&
      context.user.role !== "PENGELOLA"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Anda tidak memiliki akses.",
        },
        { status: 403 }
      );
    }

    const { id } = await params;

    // ==================================================
    // 2. DATE FILTER
    // ==================================================

    const dateParam =
      request.nextUrl.searchParams.get("date");

    const selectedDate =
      dateParam ?? getJakartaDate();

    if (!isValidDate(selectedDate)) {
      return NextResponse.json(
        {
          success: false,
          message: "Tanggal tidak valid.",
        },
        { status: 400 }
      );
    }

    // Menggunakan zona waktu WIB (UTC+7).
    // Awal hari: 00:00 WIB.
    // Akhir hari: 00:00 WIB hari berikutnya.

    const [year, month, day] = selectedDate
      .split("-")
      .map(Number);

    const startDate = new Date(
      Date.UTC(year, month - 1, day) -
        7 * 60 * 60 * 1000
    );

    const endDate = new Date(
      startDate.getTime() +
        24 * 60 * 60 * 1000
    );

    // ==================================================
    // 3. GET POND DATA
    // ==================================================

    const pond = await prisma.pond.findUnique({
      where: {
        id,
      },

      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,

        devices: {
          where: {
            type: "SENSOR",
          },

          orderBy: {
            createdAt: "asc",
          },

          select: {
            id: true,
            name: true,
            deviceCode: true,
            isActive: true,
            lastSeenAt: true,
          },
        },
      },
    });

    if (!pond) {
      return NextResponse.json(
        {
          success: false,
          message: "Kolam tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    // ==================================================
    // 4. GET WATER QUALITY HISTORY
    // ==================================================

    const readings =
      await prisma.waterQualityReading.findMany({
        where: {
          pondId: id,

          measuredAt: {
            gte: startDate,
            lt: endDate,
          },

          parameter: {
            in: parameters,
          },
        },

        orderBy: [
          {
            measuredAt: "desc",
          },
          {
            createdAt: "desc",
          },
        ],

        take: 1000,

        select: {
          id: true,
          parameter: true,
          value: true,
          unit: true,
          measuredAt: true,

          device: {
            select: {
              name: true,
            },
          },
        },
      });

    // ==================================================
    // 5. GET LATEST READING
    // ==================================================

    const latest: Record<
      Parameter,
      LatestReading
    > = {
      PH: null,
      TEMPERATURE: null,
      TDS: null,
    };

    const formattedReadings = readings.map(
      (reading) => {
        const item = {
          id: reading.id,

          parameter:
            reading.parameter as Parameter,

          value: Number(
            reading.value.toString()
          ),

          unit: reading.unit,

          measuredAt:
            reading.measuredAt.toISOString(),

          deviceName:
            reading.device?.name ?? null,
        };

        const parameter =
          reading.parameter as Parameter;

        // Karena data diurutkan DESC,
        // pembacaan pertama adalah data terbaru.

        if (latest[parameter] === null) {
          latest[parameter] = {
            value: item.value,
            unit: item.unit,
            measuredAt: item.measuredAt,
            deviceName: item.deviceName,
          };
        }

        return item;
      }
    );

    // ==================================================
    // 6. GET NORMAL THRESHOLD CONFIGURATION
    // FROM REMINDER RULES
    // ==================================================

    const thresholds = createThresholds();

    const rules = await prisma.reminderRule.findMany({
      where: {
        pondId: id,
        triggerType: "WATER_QUALITY",
        isActive: true,
      },

      orderBy: {
        updatedAt: "desc",
      },

      select: {
        parameter: true,
        minimumValue: true,
        maximumValue: true,

        conditionGroups: {
          select: {
            conditions: {
              select: {
                source: true,
                parameter: true,
                operator: true,
                value: true,
                upperValue: true,
              },
            },
          },
        },
      },
    });

    // ==================================================
    // 7. THRESHOLD HELPER
    // ==================================================

    function setMinimum(
      parameter: Parameter,
      value: number | null
    ) {
      if (
        value !== null &&
        thresholds[parameter].minimum === null
      ) {
        thresholds[parameter].minimum = value;
      }
    }

    function setMaximum(
      parameter: Parameter,
      value: number | null
    ) {
      if (
        value !== null &&
        thresholds[parameter].maximum === null
      ) {
        thresholds[parameter].maximum = value;
      }
    }

    // ==================================================
    // 8. PROCESS REMINDER RULES
    // ==================================================

    for (const rule of rules) {
      // ----------------------------------------------
      // LEGACY THRESHOLD CONFIGURATION
      // ----------------------------------------------

      if (rule.parameter) {
        const parameter =
          rule.parameter as Parameter;

        setMinimum(
          parameter,
          toNumber(rule.minimumValue)
        );

        setMaximum(
          parameter,
          toNumber(rule.maximumValue)
        );
      }

      // ----------------------------------------------
      // CONDITION GROUP CONFIGURATION
      // ----------------------------------------------

      for (const group of rule.conditionGroups) {
        for (const condition of group.conditions) {
          if (
            condition.source !== "WATER_QUALITY" ||
            !condition.parameter
          ) {
            continue;
          }

          const parameter =
            condition.parameter as Parameter;

          const value = toNumber(
            condition.value
          );

          const upperValue = toNumber(
            condition.upperValue
          );

          switch (condition.operator) {
            // Nilai di bawah batas minimum.
            case "LT":
            case "LTE":
              setMinimum(
                parameter,
                value
              );
              break;

            // Nilai di atas batas maksimum.
            case "GT":
            case "GTE":
              setMaximum(
                parameter,
                value
              );
              break;

            // Nilai normal berada di antara dua batas.
            case "OUTSIDE_RANGE":
              setMinimum(
                parameter,
                value
              );

              setMaximum(
                parameter,
                upperValue
              );
              break;

            default:
              break;
          }
        }
      }
    }

    // ==================================================
    // 9. CALCULATE PARAMETER STATUS
    // ==================================================

    const status: Record<
      Parameter,
      ParameterStatus
    > = {
      PH: "NOT_CONFIGURED",
      TEMPERATURE: "NOT_CONFIGURED",
      TDS: "NOT_CONFIGURED",
    };

    for (const parameter of parameters) {
      const reading = latest[parameter];

      const threshold =
        thresholds[parameter];

      // Tidak ada pembacaan sensor.
      if (!reading) {
        status[parameter] =
          "NOT_CONFIGURED";

        continue;
      }

      // Ambang batas belum diatur.
      if (
        threshold.minimum === null &&
        threshold.maximum === null
      ) {
        status[parameter] =
          "NOT_CONFIGURED";

        continue;
      }

      // Periksa batas minimum.
      const belowMinimum =
        threshold.minimum !== null &&
        reading.value < threshold.minimum;

      // Periksa batas maksimum.
      const aboveMaximum =
        threshold.maximum !== null &&
        reading.value > threshold.maximum;

      // Tentukan status parameter.
      status[parameter] =
        belowMinimum || aboveMaximum
          ? "NEEDS_ATTENTION"
          : "NORMAL";
    }

    // ==================================================
    // 10. FORMAT POND DATA
    // ==================================================

    const formattedPond = {
      id: pond.id,
      name: pond.name,
      description: pond.description,
      isActive: pond.isActive,
    };

    // ==================================================
    // 11. FORMAT DEVICE DATA
    // ==================================================

    const formattedDevices =
      pond.devices.map((device) => ({
        id: device.id,
        name: device.name,
        deviceCode: device.deviceCode,
        isActive: device.isActive,

        lastSeenAt:
          device.lastSeenAt?.toISOString() ?? null,
      }));

    // ==================================================
    // 12. RESPONSE
    // ==================================================

    return NextResponse.json(
      {
        success: true,

        data: {
          pond: formattedPond,

          devices: formattedDevices,

          selectedDate,

          latest,

          readings: formattedReadings,

          thresholds,

          status,
        },
      },
      {
        status: 200,

        headers: {
          "Cache-Control": "no-store",
        },
      }
    );

  } catch (error) {
    // ==================================================
    // ERROR HANDLING
    // ==================================================

    console.error(
      "POND MONITORING DETAIL ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        message:
          "Gagal mengambil data monitoring kolam.",
      },
      {
        status: 500,
      }
    );
  }
}
