import { getFirebaseDatabase, readDeviceTelemetryEvents } from "@/lib/iot/firebase-admin";
import {
  FEEDER_TELEMETRY_MAX_AGE_MS
} from "@/lib/iot/config";
export type FeederMetricDevice = {
  id: string;
  name: string;
  deviceCode: string;
};

export type FeederMetricReading = {
  id: string;
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  value: number;
  unit: "%";
  measuredAt: string;
};

/** Read HC-SR04 hopper percentage history from Firebase RTDB. */
export async function readFeederMetricReadings(
  devices: FeederMetricDevice[],
  fromMs: number,
  toMs: number,
  limitPerDevice = 1000,
): Promise<FeederMetricReading[]> {
  const readings = await Promise.all(devices.map(async (device) => {
    const events = await readDeviceTelemetryEvents(device.deviceCode, fromMs, toMs, limitPerDevice);
    const rows: FeederMetricReading[] = [];
    for (const event of events) {
      const value = event.readings.HOPPER_REMAINING_PERCENT;
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) continue;
      const measuredAt = event.readingTimes.HOPPER_REMAINING_PERCENT || event.measuredAt;
      if (measuredAt < fromMs || measuredAt > toMs) continue;
      rows.push({
        id: `${device.id}:${event.id}:HOPPER_REMAINING_PERCENT`,
        deviceId: device.id,
        deviceCode: device.deviceCode,
        deviceName: device.name,
        value,
        unit: "%",
        measuredAt: new Date(measuredAt).toISOString(),
      });
    }
    return rows;
  }));
  return readings.flat().sort((a, b) => new Date(a.measuredAt).getTime() - new Date(b.measuredAt).getTime());
}

export async function readLatestFeederMetric(
  devices: FeederMetricDevice[],
  now = Date.now(),
): Promise<FeederMetricReading | null> {
  const latest = await Promise.all(devices.map(async (device) => {
    const snapshot = await getFirebaseDatabase()
      .ref(`devices/${device.deviceCode}/telemetry/latest`)
      .get();
    const raw = snapshot.val() as Record<string, unknown> | null;
    const readings = raw?.readings && typeof raw.readings === "object"
      ? raw.readings as Record<string, unknown>
      : {};
    const readingTimes = raw?.readingTimes && typeof raw.readingTimes === "object"
      ? raw.readingTimes as Record<string, unknown>
      : {};
    const value = Number(readings.HOPPER_REMAINING_PERCENT);
    const measuredAtMs = Number(readingTimes.HOPPER_REMAINING_PERCENT ?? raw?.measuredAt ?? raw?.receivedAt ?? 0);
    if (!Number.isFinite(value) || value < 0 || value > 100 || measuredAtMs <= 0 || measuredAtMs > now + 60_000) return null;
    return {
      id: `${device.id}:latest:HOPPER_REMAINING_PERCENT`,
      deviceId: device.id,
      deviceCode: device.deviceCode,
      deviceName: device.name,
      value,
      unit: "%" as const,
      measuredAt: new Date(measuredAtMs).toISOString(),
    } satisfies FeederMetricReading;
  }));
  return latest.filter((item): item is FeederMetricReading => item !== null)
    .sort((a, b) => new Date(a.measuredAt).getTime() - new Date(b.measuredAt).getTime())
    .at(-1) ?? null;
}

export function getFeederFillState(value: number | null, measuredAt: string | null, now = Date.now()) {
  if (value === null || !measuredAt) return "NO_DATA" as const;
  const timestamp = new Date(measuredAt).getTime();
  if (
    !Number.isFinite(timestamp) ||
    now - timestamp > FEEDER_TELEMETRY_MAX_AGE_MS ||
    timestamp > now + 60_000
  ) return "STALE" as const;
  if (value <= 0) return "EMPTY" as const;
  if (value >= 100) return "FULL" as const;
  return "FILLED" as const;
}
