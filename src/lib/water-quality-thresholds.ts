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
 * Pond records store default bounds. New ponds receive these values from the
 * Prisma defaults; existing user-configured pond values are preserved by the
 * migration. Active sensor reminder rules override relevant bounds, preserving
 * the IF-3 -> IF-2 configuration flow.
 */
export async function getPondWaterQualityThresholds(
  pondId: string,
): Promise<WaterThresholdMap> {
  const pond = await prisma.pond.findFirst({
    where: { id: pondId, deletedAt: null },
    select: {
      phMinimum: true,
      phMaximum: true,
      temperatureMinimum: true,
      temperatureMaximum: true,
      tdsMinimum: true,
      tdsMaximum: true,
    },
  });

  const defaults: Record<WaterParameterKey, ThresholdBounds> = pond
    ? {
        PH: { minimum: Number(pond.phMinimum), maximum: Number(pond.phMaximum) },
        TEMPERATURE: { minimum: Number(pond.temperatureMinimum), maximum: Number(pond.temperatureMaximum) },
        TDS: { minimum: Number(pond.tdsMinimum), maximum: Number(pond.tdsMaximum) },
      }
    : DEFAULT_POND_WATER_THRESHOLDS;

  const minimums: Record<WaterParameterKey, number[]> = { PH: [], TEMPERATURE: [], TDS: [] };
  const maximums: Record<WaterParameterKey, number[]> = { PH: [], TEMPERATURE: [], TDS: [] };
  const ruleIds: Record<WaterParameterKey, Set<string>> = { PH: new Set(), TEMPERATURE: new Set(), TDS: new Set() };

  const rules = await prisma.reminderRule.findMany({
    where: {
      isActive: true,
      pondId,
      triggerType: { in: ["DEVICE_METRIC", "WATER_QUALITY"] },
    },
    select: {
      id: true,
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

  for (const rule of rules) {
    if (rule.parameter && WATER_PARAMETERS.includes(rule.parameter as WaterParameterKey)) {
      const parameter = rule.parameter as WaterParameterKey;
      const min = rule.minimumValue === null ? null : Number(rule.minimumValue);
      const max = rule.maximumValue === null ? null : Number(rule.maximumValue);
      if (min !== null && Number.isFinite(min)) minimums[parameter].push(min);
      if (max !== null && Number.isFinite(max)) maximums[parameter].push(max);
      if (min !== null || max !== null) ruleIds[parameter].add(rule.id);
    }

    for (const group of rule.conditionGroups) {
      for (const condition of group.conditions) {
        if (condition.source !== "WATER_QUALITY" || !condition.parameter) continue;
        const parameter = condition.parameter as WaterParameterKey;
        if (!WATER_PARAMETERS.includes(parameter)) continue;
        const value = Number(condition.value);
        const upper = condition.upperValue === null ? null : Number(condition.upperValue);
        if (!Number.isFinite(value)) continue;

        switch (condition.operator) {
          // A trigger above an upper limit means the safe maximum is the
          // configured value; a trigger below a lower limit means the safe
          // minimum is the configured value.
          case "GT":
          case "GTE":
            maximums[parameter].push(value);
            ruleIds[parameter].add(rule.id);
            break;
          case "LT":
          case "LTE":
            minimums[parameter].push(value);
            ruleIds[parameter].add(rule.id);
            break;
          case "OUTSIDE_RANGE":
            if (upper !== null && Number.isFinite(upper)) {
              minimums[parameter].push(value);
              maximums[parameter].push(upper);
              ruleIds[parameter].add(rule.id);
            }
            break;
          default:
            break;
        }
      }
    }
  }

  const result = {} as WaterThresholdMap;
  for (const parameter of WATER_PARAMETERS) {
    const minimumValue = minimums[parameter].length
      ? Math.max(...minimums[parameter])
      : defaults[parameter].minimum;
    const maximumValue = maximums[parameter].length
      ? Math.min(...maximums[parameter])
      : defaults[parameter].maximum;

    result[parameter] = {
      minimumValue,
      maximumValue,
      isConfigured: Number.isFinite(minimumValue) && Number.isFinite(maximumValue),
      ruleCount: ruleIds[parameter].size,
      isConflict: minimumValue > maximumValue,
    };
  }

  return result;
}
