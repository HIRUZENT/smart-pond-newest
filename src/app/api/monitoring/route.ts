
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { getPondWaterQualityThresholds } from "@/lib/water-quality-thresholds";
import {
  isDevicePresenceOnline,
  readDevicePresence,
} from "@/lib/iot/firebase-admin";
import { readLatestPondRealtimeWaterReadings } from "@/lib/iot/monitoring-readings";
import { FEEDER_TELEMETRY_MAX_AGE_MS } from "@/lib/iot/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const parameters = ["PH", "TEMPERATURE", "TDS"] as const;
type Parameter = (typeof parameters)[number];
type ParameterStatus = "NORMAL" | "NEEDS_ATTENTION" | "NOT_CONFIGURED";

const DEFAULT_PERIOD_HOURS = 24;


type FeederSummary = {
  deviceId: string | null;
  deviceCode: string | null;
  deviceName: string | null;
  value: number | null;
  unit: string;
  measuredAt: string | null;
  state: "EMPTY" | "FILLED" | "FULL" | "STALE" | "NO_DATA";
};

function getFeederSummary(
  device: {
    id: string;
    deviceCode: string;
    name: string;
  } | null,
  reading: {
    value: number;
    unit: string;
    measuredAt: Date;
  } | null,
  now: Date
): FeederSummary {
  if (!device || !reading) {
    return {
      deviceId: device?.id ?? null,
      deviceCode: device?.deviceCode ?? null,
      deviceName: device?.name ?? null,
      value: null,
      unit: "%",
      measuredAt: null,
      state: "NO_DATA",
    };
  }

  const value = Number(reading.value);

  let state: FeederSummary["state"];

  if (now.getTime() - reading.measuredAt.getTime() > FEEDER_TELEMETRY_MAX_AGE_MS) {
    state = "STALE";
  } else if (value <= 0) {
    state = "EMPTY";
  } else if (value >= 100) {
    state = "FULL";
  } else {
    state = "FILLED";
  }

  return {
    deviceId: device.id,
    deviceCode: device.deviceCode,
    deviceName: device.name,
    value,
    unit: reading.unit,
    measuredAt: reading.measuredAt.toISOString(),
    state,
  };
}

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  try {
    const searchParams = request.nextUrl.searchParams;
    const pondId = searchParams.get("pondId");
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");
    const now = new Date();

    const to = toParam ? new Date(toParam) : now;
    const from = fromParam
      ? new Date(fromParam)
      : new Date(to.getTime() - DEFAULT_PERIOD_HOURS * 60 * 60 * 1000);

    const sevenDayCutoff = new Date(
      now.getTime() - 7 * 24 * 60 * 60 * 1000
    );

    if (
      Number.isNaN(from.getTime()) ||
      Number.isNaN(to.getTime()) ||
      from > to ||
      from < sevenDayCutoff ||
      to > new Date(now.getTime() + 60_000)
    ) {
      return apiError("Rentang waktu tidak valid.");
    }

    // MySQL supplies pond and device identity.
    // Water quality telemetry is read from Firebase RTDB.
    // Feeder metrics are read from MySQL.
    const ponds = await prisma.pond.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        ...(pondId ? { id: pondId } : {}),
      },
      include: {
        devices: {
          where: {
            type: {
              in: ["SENSOR", "FEEDER"],
            },
            isActive: true,
          },
          select: {
            id: true,
            name: true,
            deviceCode: true,
            type: true,
          },
        },
      },
      orderBy: { name: "asc" },
    });

    // Collect active feeder devices from all ponds.
    const feederDevices = ponds.flatMap((pond) =>
      pond.devices
        .filter((device) => device.type === "FEEDER")
        .map((device) => ({
          ...device,
          pondId: pond.id,
        }))
    );

    // Ambil satu metric terbaru per perangkat feeder, bukan seluruh histori.

    // Ambil satu metric terbaru per perangkat feeder.
    // Pengelompokan menggunakan pondId dari penugasan perangkat SAAT INI,
    // bukan pondId historis yang tersimpan pada telemetry.
    const latestFeederRows = await Promise.all(
      feederDevices.map(async (device) => {
        const reading = await prisma.deviceMetricReading.findFirst({
          where: {
            deviceId: device.id,
            metricKey: "HOPPER_REMAINING_PERCENT",
          },
          orderBy: [
            { measuredAt: "desc" },
            { receivedAt: "desc" },
          ],
          select: {
            deviceId: true,
            value: true,
            unit: true,
            measuredAt: true,
          },
        });

        return reading
          ? {
            ...reading,

            // Gunakan kolam tempat perangkat ditugaskan sekarang.
            pondId: device.pondId,

            deviceCode: device.deviceCode,
            deviceName: device.name,
          }
          : null;
      })
    );

    const latestFeederByPond = new Map<
      string,
      NonNullable<(typeof latestFeederRows)[number]>
    >();

    for (const reading of latestFeederRows) {
      if (!reading) continue;

      const current = latestFeederByPond.get(reading.pondId);

      if (
        !current ||
        reading.measuredAt.getTime() >
        current.measuredAt.getTime()
      ) {
        latestFeederByPond.set(reading.pondId, reading);
      }
    }

    const summaries = await Promise.all(
      ponds.map(async (pond) => {
        const sensorDevices = pond.devices.filter(
          (device) => device.type === "SENSOR"
        );

        const pondFeederDevices = pond.devices.filter(
          (device) => device.type === "FEEDER"
        );

        const [realtimeReadings, devices, thresholds] = await Promise.all([
          readLatestPondRealtimeWaterReadings(sensorDevices),

          Promise.all(
            sensorDevices.map(async (device) => {
              const presence = await readDevicePresence(
                device.deviceCode
              );

              return {
                id: device.id,
                name: device.name,
                deviceCode: device.deviceCode,
                isOnline: isDevicePresenceOnline(presence),
                lastSeenAt:
                  presence.lastSeenAt > 0
                    ? new Date(presence.lastSeenAt).toISOString()
                    : null,
              };
            })
          ),

          getPondWaterQualityThresholds(pond.id),
        ]);

        const latestObject: Record<
          Parameter,
          {
            value: number;
            unit: string;
            measuredAt: string;
          } | null
        > = {
          PH: null,
          TEMPERATURE: null,
          TDS: null,
        };

        for (const reading of realtimeReadings) {
          const current = latestObject[reading.parameter];

          if (
            !current ||
            new Date(reading.measuredAt).getTime() >
            new Date(current.measuredAt).getTime()
          ) {
            latestObject[reading.parameter] = {
              value: reading.value,
              unit: reading.unit,
              measuredAt: reading.measuredAt,
            };
          }
        }

        const status: Record<Parameter, ParameterStatus> = {
          PH: "NOT_CONFIGURED",
          TEMPERATURE: "NOT_CONFIGURED",
          TDS: "NOT_CONFIGURED",
        };

        for (const parameter of parameters) {
          const reading = latestObject[parameter];
          const threshold = thresholds[parameter];

          if (
            !reading ||
            !threshold.isConfigured ||
            threshold.isConflict
          ) {
            status[parameter] = "NOT_CONFIGURED";
            continue;
          }

          const belowMinimum =
            threshold.minimumValue !== null &&
            reading.value < threshold.minimumValue;

          const aboveMaximum =
            threshold.maximumValue !== null &&
            reading.value > threshold.maximumValue;

          status[parameter] =
            belowMinimum || aboveMaximum
              ? "NEEDS_ATTENTION"
              : "NORMAL";
        }

        const parameterStatuses = Object.values(status);

        const overallStatus: ParameterStatus =
          parameterStatuses.includes("NEEDS_ATTENTION")
            ? "NEEDS_ATTENTION"
            : parameterStatuses.every(
              (item) => item === "NORMAL"
            )
              ? "NORMAL"
              : "NOT_CONFIGURED";

        // Grafik histori diambil oleh endpoint detail kolam. Ringkasan
        // dashboard hanya membutuhkan nilai terbaru setiap parameter.
        const history: Array<{
          id: string;
          parameter: string;
          value: number;
          unit: string;
          measuredAt: string;
        }> = [];

        // Get the latest feeder metric belonging to this pond.
        const latestFeederReading =
          latestFeederByPond.get(pond.id);

        // Identify the device that sent the metric.
        const latestFeederDevice = latestFeederReading
          ? pondFeederDevices.find(
            (device) =>
              device.id === latestFeederReading.deviceId
          ) ?? null
          : pondFeederDevices[0] ?? null;

        const feeder = getFeederSummary(
          latestFeederDevice,
          latestFeederReading
            ? {
              value: Number(latestFeederReading.value),
              unit: latestFeederReading.unit,
              measuredAt: latestFeederReading.measuredAt,
            }
            : null,
          now
        );

        return {
          pond: {
            id: pond.id,
            name: pond.name,
            description: pond.description,
          },
          devices,
          feeder,
          latest: latestObject,
          status,
          thresholds,
          overallStatus,
          history,
        };
      })
    );

    return NextResponse.json(
      {
        success: true,
        data: summaries,
        period: {
          from: from.toISOString(),
          to: to.toISOString(),
        },
        updatedAt: new Date().toISOString(),
        dataSource: {
          waterQuality: "FIREBASE_REALTIME_DATABASE",
          feeder: "MYSQL_DEVICE_METRIC_READINGS",
        },
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error("[MONITORING_GET_ERROR]", error);

    return apiError(
      "Gagal mengambil data monitoring kolam.",
      503
    );
  }
}
