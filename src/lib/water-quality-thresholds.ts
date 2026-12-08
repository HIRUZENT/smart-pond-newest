import { prisma } from "@/lib/prisma";

export const WATER_PARAMETERS = ["PH", "TEMPERATURE", "TDS"] as const;
export type WaterParameterKey = (typeof WATER_PARAMETERS)[number];

export type WaterThreshold = {
  minimumValue: number | null;
  maximumValue: number | null;
  isConfigured: boolean;
  ruleCount: number;
  isConflict: boolean;
};

export type WaterThresholdMap = Record<WaterParameterKey, WaterThreshold>;

type ThresholdBounds = { minimum: number; maximum: number };

export const DEFAULT_POND_WATER_THRESHOLDS: Record<WaterParameterKey, ThresholdBounds> = {
  PH: { minimum: 6.5, maximum: 8.5 },
  TEMPERATURE: { minimum: 6.5, maximum: 7.5 },
  TDS: { minimum: 6.5, maximum: 8.3 },
};

/**
 * The pond record is the single persisted source of truth for FR-1 status
 * boundaries. FR-2 water-quality reminder rules also update these pond fields
 * when they are created or edited, while their own conditions remain the
 * trigger definition for reminder events. This allows the administrator to
 * edit the same per-pond boundaries from FR-7 and have both monitoring views
 * use the saved values consistently.
 */
export async function getPondWaterQualityThresholds(
  pondId: string,
): Promise<WaterThresholdMap> {
  const pond = await prisma.pond.findUnique({
    where: { id: pondId },
    select: {
      phMinimum: true,
      phMaximum: true,
      temperatureMinimum: true,
      temperatureMaximum: true,
      tdsMinimum: true,
      tdsMaximum: true,
    },
  });

  const bounds: Record<WaterParameterKey, ThresholdBounds> = pond
    ? {
        PH: { minimum: Number(pond.phMinimum), maximum: Number(pond.phMaximum) },
        TEMPERATURE: {
          minimum: Number(pond.temperatureMinimum),
          maximum: Number(pond.temperatureMaximum),
        },
        TDS: { minimum: Number(pond.tdsMinimum), maximum: Number(pond.tdsMaximum) },
      }
    : DEFAULT_POND_WATER_THRESHOLDS;

  const result = {} as WaterThresholdMap;
  for (const parameter of WATER_PARAMETERS) {
    const minimumValue = bounds[parameter].minimum;
    const maximumValue = bounds[parameter].maximum;
    const valid = Number.isFinite(minimumValue) && Number.isFinite(maximumValue);

    result[parameter] = {
      minimumValue: valid ? minimumValue : null,
      maximumValue: valid ? maximumValue : null,
      isConfigured: valid && minimumValue < maximumValue,
      ruleCount: 0,
      isConflict: valid && minimumValue >= maximumValue,
    };
  }

  return result;
}
