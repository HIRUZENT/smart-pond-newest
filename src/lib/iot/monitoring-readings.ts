import { readDeviceTelemetryEvents } from "@/lib/iot/firebase-admin";

export type WaterQualityParameter = "PH" | "TEMPERATURE" | "TDS";

export type RealtimeWaterQualityReading = {
  id: string;
  parameter: WaterQualityParameter;
  value: number;
  unit: string;
  measuredAt: string;
  deviceId: string;
  deviceName: string;
};

export type PondSensorDevice = {
  id: string;
  name: string;
  deviceCode: string;
};

const PARAMETERS: WaterQualityParameter[] = ["PH", "TEMPERATURE", "TDS"];

const DEFAULT_UNITS: Record<WaterQualityParameter, string> = {
  PH: "pH",
  TEMPERATURE: "°C",
  TDS: "mg/L",
};

/**
 * Reads monitoring readings from Firebase RTDB telemetry/events.
 * MySQL is deliberately not queried here; it remains the relational/history
 * store used by the FR-2 rule evaluator and application reports.
 */
export async function readPondRealtimeWaterReadings(
  devices: PondSensorDevice[],
  fromMs: number,
  toMs: number,
  limitPerDevice = 5000
): Promise<RealtimeWaterQualityReading[]> {
  const perDevice = await Promise.all(
    devices.map(async (device) => {
      const events = await readDeviceTelemetryEvents(
        device.deviceCode,
        fromMs,
        toMs,
        limitPerDevice
      );

      const rows: RealtimeWaterQualityReading[] = [];

      for (const event of events) {
        for (const parameter of PARAMETERS) {
          const value = event.readings[parameter];
          if (typeof value !== "number" || !Number.isFinite(value)) continue;

          const measuredAtMs =
            event.readingTimes[parameter] || event.measuredAt;
          if (measuredAtMs < fromMs || measuredAtMs > toMs) continue;

          rows.push({
            id: `${device.id}:${event.id}:${parameter}`,
            parameter,
            value,
            unit: event.units[parameter] || DEFAULT_UNITS[parameter],
            measuredAt: new Date(measuredAtMs).toISOString(),
            deviceId: device.id,
            deviceName: device.name,
          });
        }
      }

      return rows;
    })
  );

  return perDevice
    .flat()
    .sort(
      (a, b) =>
        new Date(a.measuredAt).getTime() -
        new Date(b.measuredAt).getTime()
    );
}
