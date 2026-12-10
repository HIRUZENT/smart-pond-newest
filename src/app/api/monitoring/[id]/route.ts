import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { getPondWaterQualityThresholds } from "@/lib/water-quality-thresholds";
import {
  isDevicePresenceOnline,
  readDevicePresence,
} from "@/lib/iot/firebase-admin";
import { readPondRealtimeWaterReadings } from "@/lib/iot/monitoring-readings";
import { readFeederMetricReadings, readLatestFeederMetric, getFeederFillState } from "@/lib/iot/feeder-metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Parameter = "PH" | "TEMPERATURE" | "TDS";
type ParameterStatus = "NORMAL" | "NEEDS_ATTENTION" | "NOT_CONFIGURED";
type Threshold = { minimum: number | null; maximum: number | null };
type ThresholdMap = Record<Parameter, Threshold>;
type LatestReading = {
  value: number;
  unit: string;
  measuredAt: string;
  deviceName: string | null;
} | null;

const parameters: Parameter[] = ["PH", "TEMPERATURE", "TDS"];

function getJakartaDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const dateParam = request.nextUrl.searchParams.get("date");
    const selectedDate = dateParam ?? getJakartaDate();

    if (!isValidDate(selectedDate)) {
      return NextResponse.json(
        { success: false, message: "Tanggal tidak valid." },
        { status: 400 }
      );
    }

    const [currentYear, currentMonth, currentDay] = getJakartaDate().split("-").map(Number);
    const todayUtc = Date.UTC(currentYear, currentMonth - 1, currentDay);
    const [selectedYear, selectedMonth, selectedDay] = selectedDate.split("-").map(Number);
    const selectedUtc = Date.UTC(selectedYear, selectedMonth - 1, selectedDay);
    const earliestAllowedUtc = todayUtc - 6 * 24 * 60 * 60 * 1000;

    if (selectedUtc < earliestAllowedUtc || selectedUtc > todayUtc) {
      return NextResponse.json(
        { success: false, message: "Histori hanya tersedia untuk tujuh hari terakhir." },
        { status: 400 }
      );
    }

    // Selected date is interpreted as midnight-to-midnight in Asia/Jakarta.
    const [year, month, day] = selectedDate.split("-").map(Number);
    const startDate = new Date(Date.UTC(year, month - 1, day) - 7 * 60 * 60 * 1000);
    const endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000);

    // MySQL supplies pond and device identity; telemetry values are read from RTDB.
    const pond = await prisma.pond.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
        devices: {
          where: { type: { in: ["SENSOR", "FEEDER"] }, isActive: true },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            deviceCode: true,
            isActive: true,
            type: true,
          },
        },
      },
    });

    if (!pond) {
      return NextResponse.json(
        { success: false, message: "Kolam tidak ditemukan." },
        { status: 404 }
      );
    }

    // Query a one-day margin around the selected date because an IoT batch can
    // contain readings whose individual measuredAt values differ slightly.
    const sensorDevices = pond.devices.filter((device) => device.type === "SENSOR");
    const feederDevices = pond.devices.filter((device) => device.type === "FEEDER");
    const [allRealtimeReadings, devicePresence, configuredThresholds, feederReadings, latestFeeder] =
      await Promise.all([
        readPondRealtimeWaterReadings(
          sensorDevices,
          startDate.getTime() - 24 * 60 * 60 * 1000,
          endDate.getTime() + 24 * 60 * 60 * 1000,
          20_000
        ),
        Promise.all(
          sensorDevices.map(async (device) => {
            const presence = await readDevicePresence(device.deviceCode);
            return {
              id: device.id,
              name: device.name,
              deviceCode: device.deviceCode,
              isActive: device.isActive,
              isOnline: device.isActive && isDevicePresenceOnline(presence),
              lastSeenAt: presence.lastSeenAt > 0
                ? new Date(presence.lastSeenAt).toISOString()
                : null,
            };
          })
        ),
        getPondWaterQualityThresholds(id),
        readFeederMetricReadings(feederDevices, startDate.getTime(), endDate.getTime() - 1, 20_000),
        readLatestFeederMetric(feederDevices),
      ]);

    const readings = allRealtimeReadings
      .filter((reading) => {
        const measuredAt = new Date(reading.measuredAt).getTime();
        return measuredAt >= startDate.getTime() && measuredAt < endDate.getTime();
      })
      .map((reading) => ({
        id: reading.id,
        deviceId: reading.deviceId,
        parameter: reading.parameter,
        value: reading.value,
        unit: reading.unit,
        measuredAt: reading.measuredAt,
        deviceName: reading.deviceName,
      }))
      .sort(
        (a, b) =>
          new Date(b.measuredAt).getTime() -
          new Date(a.measuredAt).getTime()
      );

    const latest: Record<Parameter, LatestReading> = {
      PH: null,
      TEMPERATURE: null,
      TDS: null,
    };

    for (const reading of readings) {
      if (latest[reading.parameter] === null) {
        latest[reading.parameter] = {
          value: reading.value,
          unit: reading.unit,
          measuredAt: reading.measuredAt,
          deviceName: reading.deviceName,
        };
      }
    }

    const thresholds: ThresholdMap = {
      PH: {
        minimum: configuredThresholds.PH.minimumValue,
        maximum: configuredThresholds.PH.maximumValue,
      },
      TEMPERATURE: {
        minimum: configuredThresholds.TEMPERATURE.minimumValue,
        maximum: configuredThresholds.TEMPERATURE.maximumValue,
      },
      TDS: {
        minimum: configuredThresholds.TDS.minimumValue,
        maximum: configuredThresholds.TDS.maximumValue,
      },
    };

    const status: Record<Parameter, ParameterStatus> = {
      PH: "NOT_CONFIGURED",
      TEMPERATURE: "NOT_CONFIGURED",
      TDS: "NOT_CONFIGURED",
    };

    for (const parameter of parameters) {
      const reading = latest[parameter];
      const threshold = thresholds[parameter];
      const thresholdConflict = configuredThresholds[parameter].isConflict;

      if (!reading || thresholdConflict ||
        (threshold.minimum === null && threshold.maximum === null)) {
        status[parameter] = "NOT_CONFIGURED";
        continue;
      }

      const belowMinimum =
        threshold.minimum !== null && reading.value < threshold.minimum;
      const aboveMaximum =
        threshold.maximum !== null && reading.value > threshold.maximum;

      status[parameter] =
        belowMinimum || aboveMaximum ? "NEEDS_ATTENTION" : "NORMAL";
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          pond: {
            id: pond.id,
            name: pond.name,
            description: pond.description,
            isActive: pond.isActive,
          },
          devices: devicePresence,
          selectedDate,
          latest,
          readings,
          feeder: latestFeeder ? {
            ...latestFeeder,
            state: getFeederFillState(latestFeeder.value, latestFeeder.measuredAt),
          } : {
            deviceId: null,
            deviceCode: null,
            deviceName: null,
            value: null,
            unit: "%",
            measuredAt: null,
            state: "NO_DATA",
          },
          feederReadings,
          thresholds,

          thresholdConflicts: {
            PH: configuredThresholds.PH.isConflict,
            TEMPERATURE: configuredThresholds.TEMPERATURE.isConflict,
            TDS: configuredThresholds.TDS.isConflict,
          },

          status,
        },
        dataSource: "FIREBASE_REALTIME_DATABASE",
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("POND MONITORING DETAIL ERROR:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil data monitoring dari Firebase Realtime Database.",
      },
      { status: 503 }
    );
  }
}
