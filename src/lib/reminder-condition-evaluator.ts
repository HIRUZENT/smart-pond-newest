import type { Prisma } from "@/generated/prisma/client";

import {
  createReminderRecipients,
} from "@/lib/reminder-notifications";

import type {
  WebPushPayload,
} from "@/lib/web-push";

type WaterParameter =
  | "PH"
  | "TEMPERATURE"
  | "TDS";

type ReminderReadingContext =
  | {
      source: "WATER_QUALITY";
      id: string;
      pondId: string;
      parameter: WaterParameter;
      value: number;
      unit: string;
      measuredAt: Date;
    }
  | {
      source: "DEVICE_TELEMETRY";
      id: string;
      pondId: string;
      deviceId: string;
      metricKey: string;
      value: number;
      unit: string;
      measuredAt: Date;
    };

type ReminderPushJob = {
  userIds: string[];
  payload: WebPushPayload;
};

type ConditionLike = {
  source: "WATER_QUALITY" | "DEVICE_TELEMETRY";
  parameter: WaterParameter | null;
  deviceId: string | null;
  metricKey: string;
  operator: string;
  value: unknown;
  upperValue: unknown;
  unit: string | null;
};

type LatestReading = {
  id: string;
  value: number;
  unit: string;
  measuredAt: Date;
};

type EvaluatedCondition = {
  label: string;
  source: string;
  operator: string;
  threshold: number;
  upperThreshold: number | null;
  observedValue: number | null;
  unit: string | null;
  readingId: string | null;
  matched: boolean;
};

async function getLatestConditionReading(
  tx: Prisma.TransactionClient,
  pondId: string,
  condition: ConditionLike
): Promise<LatestReading | null> {
  if (condition.source === "WATER_QUALITY") {
    if (!condition.parameter) {
      return null;
    }

    const reading =
      await tx.waterQualityReading.findFirst({
        where: {
          pondId,
          parameter: condition.parameter,
        },

        orderBy: [
          { measuredAt: "desc" },
          { receivedAt: "desc" },
        ],
      });

    if (!reading) {
      return null;
    }

    return {
      id: reading.id,
      value: Number(reading.value),
      unit: reading.unit,
      measuredAt: reading.measuredAt,
    };
  }

  if (!condition.deviceId) {
    return null;
  }

  const reading =
    await tx.deviceMetricReading.findFirst({
      where: {
        pondId,
        deviceId: condition.deviceId,
        metricKey: condition.metricKey,
      },

      orderBy: [
        { measuredAt: "desc" },
        { receivedAt: "desc" },
      ],
    });

  if (!reading) {
    return null;
  }

  return {
    id: reading.id,
    value: Number(reading.value),
    unit: reading.unit,
    measuredAt: reading.measuredAt,
  };
}

function matchesIncomingReading(
  condition: ConditionLike,
  reading: ReminderReadingContext
): boolean {
  if (condition.source === "WATER_QUALITY") {
    return (
      reading.source === "WATER_QUALITY" &&
      reading.parameter === condition.parameter
    );
  }

  return (
    reading.source === "DEVICE_TELEMETRY" &&
    reading.deviceId === condition.deviceId &&
    reading.metricKey === condition.metricKey
  );
}

function evaluateOperator(
  observedValue: number,
  condition: ConditionLike
): boolean {
  const value = Number(String(condition.value));

  const upperValue =
    condition.upperValue == null
      ? null
      : Number(String(condition.upperValue));

  if (!Number.isFinite(value)) {
    return false;
  }

  switch (condition.operator) {
    case "LT":
      return observedValue < value;

    case "LTE":
      return observedValue <= value;

    case "GT":
      return observedValue > value;

    case "GTE":
      return observedValue >= value;

    case "EQ":
      return observedValue === value;

    case "NEQ":
      return observedValue !== value;

    case "BETWEEN":
      return (
        upperValue !== null &&
        Number.isFinite(upperValue) &&
        observedValue >= value &&
        observedValue <= upperValue
      );

    case "OUTSIDE_RANGE":
      return (
        upperValue !== null &&
        Number.isFinite(upperValue) &&
        (
          observedValue < value ||
          observedValue > upperValue
        )
      );

    default:
      return false;
  }
}

async function evaluateDeviceMetricRules(
  tx: Prisma.TransactionClient,
  reading: ReminderReadingContext,
  onlyRuleId?: string
): Promise<ReminderPushJob[]> {
  const pushJobs: ReminderPushJob[] = [];

  const rules = await tx.reminderRule.findMany({
    where: {
      isActive: true,
      triggerType: "DEVICE_METRIC",
      pondId: reading.pondId,
      ...(onlyRuleId ? { id: onlyRuleId } : {}),
    },

    include: {
      assignedTo: {
        select: {
          name: true,
        },
      },

      conditionGroups: {
        orderBy: {
          groupOrder: "asc",
        },

        include: {
          conditions: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      },
    },
  });

  for (const rule of rules) {
    // Hanya evaluasi aturan yang memiliki kondisi
    // sesuai dengan data yang baru diterima.

    const triggeredByIncoming =
      rule.conditionGroups.some((group) =>
        group.conditions.some((condition) =>
          matchesIncomingReading(condition, reading)
        )
      );

    if (!onlyRuleId && !triggeredByIncoming) {
      continue;
    }

    const evaluatedGroups: Array<{
      label: string | null;
      logicOperator: string;
      matched: boolean;
      conditions: EvaluatedCondition[];
    }> = [];

    for (const group of rule.conditionGroups) {
      const evaluatedConditions: EvaluatedCondition[] = [];

      for (const condition of group.conditions) {
        const latest =
          await getLatestConditionReading(
            tx,
            reading.pondId,
            condition
          );

        const threshold = Number(
          String(condition.value)
        );

        const upperThreshold =
          condition.upperValue == null
            ? null
            : Number(String(condition.upperValue));

        const matched = latest
          ? evaluateOperator(latest.value, condition)
          : false;

        evaluatedConditions.push({
          label:
            condition.source === "WATER_QUALITY"
              ? condition.parameter ?? condition.metricKey
              : condition.metricKey,

          source: condition.source,

          operator: condition.operator,

          threshold,

          upperThreshold,

          observedValue: latest?.value ?? null,

          unit: latest?.unit ?? condition.unit,

          readingId: latest?.id ?? null,

          matched,
        });
      }

      const groupMatched =
        evaluatedConditions.length > 0 &&
        (
          group.logicOperator === "OR"
            ? evaluatedConditions.some(
                (condition) => condition.matched
              )
            : evaluatedConditions.every(
                (condition) => condition.matched
              )
        );

      evaluatedGroups.push({
        label: group.label,
        logicOperator: group.logicOperator,
        matched: groupMatched,
        conditions: evaluatedConditions,
      });
    }

    if (!evaluatedGroups.length) {
      continue;
    }

    const ruleMatched =
      rule.logicBetweenGroups === "OR"
        ? evaluatedGroups.some(
            (group) => group.matched
          )
        : evaluatedGroups.every(
            (group) => group.matched
          );

    if (!ruleMatched) {
      if (rule.lastTriggeredAt) {
        await tx.reminderRule.updateMany({
          where: { id: rule.id, lastTriggeredAt: rule.lastTriggeredAt },
          data: { lastTriggeredAt: null },
        });
      }
      continue;
    }

    // One event per abnormal episode. Keep the rule latched while the
    // condition remains abnormal; reset only after a later reading returns
    // the full rule to normal.
    if (rule.lastTriggeredAt) continue;
    const claimed = await tx.reminderRule.updateMany({
      where: { id: rule.id, lastTriggeredAt: null },
      data: { lastTriggeredAt: reading.measuredAt },
    });
    if (claimed.count !== 1) continue;

    const matchedDetails = evaluatedGroups
      .flatMap((group) => group.conditions)
      .filter((condition) => condition.matched)
      .map(
        (condition) =>
          `${condition.label}: ${condition.observedValue} ${condition.unit ?? ""}`
      )
      .join(", ");

    const reason =
      `Kondisi aturan "${rule.name}" terpenuhi. ` +
      matchedDetails;

    const triggerConditionSnapshot = {
      logicBetweenGroups: rule.logicBetweenGroups,

      groups: evaluatedGroups,
    } as Prisma.InputJsonValue;

    const eventKey =
      `DEVICE_METRIC:${rule.id}:${reading.id}`;

    const event =
      await tx.reminderEvent.upsert({
        where: {
          eventKey,
        },

        create: {
          eventKey,

          ruleId: rule.id,

          triggerType: "DEVICE_METRIC",

          pondId: reading.pondId,

          sourceWaterReadingId:
            reading.source === "WATER_QUALITY"
              ? reading.id
              : null,

          sourceDeviceMetricReadingId:
            reading.source === "DEVICE_TELEMETRY"
              ? reading.id
              : null,

          parameter:
            reading.source === "WATER_QUALITY"
              ? reading.parameter
              : null,

          observedValue:
            reading.source === "WATER_QUALITY"
              ? reading.value
              : null,

          triggerConditionSnapshot,

          actionModeSnapshot: rule.actionMode,

          instructionSnapshot: rule.instruction,

          assignedToNameSnapshot:
            rule.assignedTo?.name ?? null,

          reason,

          occurredAt: reading.measuredAt,
        },

        update: {},
      });

    const recipientIds =
      await createReminderRecipients(
        tx,
        event.id,
        {
          assignedToId: rule.assignedToId,
          createdById: rule.createdById,
        }
      );

    if (recipientIds.length > 0) {
      pushJobs.push({
        userIds: recipientIds,

        payload: {
          title:
            "SMART-POND - Pengingat Kondisi Perangkat",

          body: event.reason.slice(0, 180),

          url: `/activities/new?reminderEventId=${encodeURIComponent(event.id)}`,

          tag: `reminder-${event.id}`,
        },
      });
    }
  }

  return pushJobs;
}


/**
 * Evaluasi aturan DEVICE_METRIC memakai pembacaan terakhir yang sudah
 * tersimpan. Ini dipakai setelah aturan dibuat atau diaktifkan kembali,
 * sehingga evaluasi tidak harus menunggu sensor mengirim data baru.
 */
export async function evaluateReminderRuleAgainstLatestReadings(
  tx: Prisma.TransactionClient,
  ruleId: string
): Promise<ReminderPushJob[]> {
  const rule = await tx.reminderRule.findUnique({
    where: { id: ruleId },
    select: {
      id: true,
      isActive: true,
      triggerType: true,
      pondId: true,
      conditionGroups: {
        orderBy: { groupOrder: "asc" },
        include: {
          conditions: {
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (
    !rule ||
    !rule.isActive ||
    rule.triggerType !== "DEVICE_METRIC" ||
    !rule.pondId
  ) {
    return [];
  }

  // Ambil pembacaan terbaru dari setiap kondisi, lalu gunakan yang paling
  // baru sebagai pemicu evaluasi. Evaluator utama tetap membaca ulang setiap
  // kondisi agar logika AND/OR diterapkan pada nilai terbaru masing-masing.
  const candidates: ReminderReadingContext[] = [];

  for (const group of rule.conditionGroups) {
    for (const condition of group.conditions) {
      if (
        condition.source === "WATER_QUALITY" &&
        condition.parameter
      ) {
        const latest = await tx.waterQualityReading.findFirst({
          where: {
            pondId: rule.pondId,
            parameter: condition.parameter,
          },
          orderBy: [
            { measuredAt: "desc" },
            { receivedAt: "desc" },
          ],
        });

        if (latest) {
          candidates.push({
            source: "WATER_QUALITY",
            id: latest.id,
            pondId: rule.pondId,
            parameter: latest.parameter,
            value: Number(latest.value),
            unit: latest.unit,
            measuredAt: latest.measuredAt,
          });
        }
      } else if (
        condition.source === "DEVICE_TELEMETRY" &&
        condition.deviceId
      ) {
        const latest = await tx.deviceMetricReading.findFirst({
          where: {
            pondId: rule.pondId,
            deviceId: condition.deviceId,
            metricKey: condition.metricKey,
          },
          orderBy: [
            { measuredAt: "desc" },
            { receivedAt: "desc" },
          ],
        });

        if (latest) {
          candidates.push({
            source: "DEVICE_TELEMETRY",
            id: latest.id,
            pondId: rule.pondId,
            deviceId: latest.deviceId,
            metricKey: latest.metricKey,
            value: Number(latest.value),
            unit: latest.unit,
            measuredAt: latest.measuredAt,
          });
        }
      }
    }
  }

  const latestCandidate = candidates.sort(
    (a, b) => b.measuredAt.getTime() - a.measuredAt.getTime()
  )[0];

  if (!latestCandidate) {
    return [];
  }

  return evaluateDeviceMetricRules(
    tx,
    latestCandidate,
    rule.id
  );
}

async function evaluateLegacyWaterQualityRules(
  tx: Prisma.TransactionClient,
  reading: Extract<
    ReminderReadingContext,
    { source: "WATER_QUALITY" }
  >
): Promise<ReminderPushJob[]> {
  const pushJobs: ReminderPushJob[] = [];

  const rules = await tx.reminderRule.findMany({
    where: {
      isActive: true,
      triggerType: "WATER_QUALITY",
      pondId: reading.pondId,
      parameter: reading.parameter,
    },

    include: {
      assignedTo: {
        select: {
          name: true,
        },
      },
    },
  });

  for (const rule of rules) {
    const below =
      rule.minimumValue !== null &&
      reading.value < Number(rule.minimumValue);

    const above =
      rule.maximumValue !== null &&
      reading.value > Number(rule.maximumValue);

    if (!below && !above) {
      if (rule.lastTriggeredAt) {
        await tx.reminderRule.updateMany({
          where: { id: rule.id, lastTriggeredAt: rule.lastTriggeredAt },
          data: { lastTriggeredAt: null },
        });
      }
      continue;
    }

    if (rule.lastTriggeredAt) continue;
    const claimed = await tx.reminderRule.updateMany({
      where: { id: rule.id, lastTriggeredAt: null },
      data: { lastTriggeredAt: reading.measuredAt },
    });
    if (claimed.count !== 1) continue;

    const eventKey =
      `WATER_QUALITY:${rule.id}:${reading.id}`;

    const reason =
      `${reading.parameter} bernilai ${reading.value} ${reading.unit}, ` +
      `berada di luar batas aturan "${rule.name}".`;

    const event =
      await tx.reminderEvent.upsert({
        where: {
          eventKey,
        },

        create: {
          eventKey,

          ruleId: rule.id,

          triggerType: "WATER_QUALITY",

          pondId: reading.pondId,

          sourceWaterReadingId: reading.id,

          parameter: reading.parameter,

          observedValue: reading.value,

          minimumValueSnapshot: rule.minimumValue,

          maximumValueSnapshot: rule.maximumValue,

          actionModeSnapshot: rule.actionMode,

          instructionSnapshot: rule.instruction,

          assignedToNameSnapshot:
            rule.assignedTo?.name ?? null,

          reason,

          occurredAt: reading.measuredAt,
        },

        update: {},
      });

    const recipientIds =
      await createReminderRecipients(
        tx,
        event.id,
        {
          assignedToId: rule.assignedToId,
          createdById: rule.createdById,
        }
      );

    if (recipientIds.length > 0) {
      pushJobs.push({
        userIds: recipientIds,

        payload: {
          title:
            "SMART-POND - Pengingat Kualitas Air",

          body: event.reason.slice(0, 180),

          url: `/activities/new?reminderEventId=${encodeURIComponent(event.id)}`,

          tag: `reminder-${event.id}`,
        },
      });
    }
  }

  return pushJobs;
}

export async function evaluateReminderRulesForReading(
  tx: Prisma.TransactionClient,
  reading: ReminderReadingContext
): Promise<ReminderPushJob[]> {
  const pushJobs: ReminderPushJob[] = [];

  // Evaluasi aturan kualitas air lama.
  if (reading.source === "WATER_QUALITY") {
    const legacyJobs =
      await evaluateLegacyWaterQualityRules(
        tx,
        reading
      );

    pushJobs.push(...legacyJobs);
  }

  // Evaluasi aturan kondisi berbasis grup.
  const metricJobs =
    await evaluateDeviceMetricRules(
      tx,
      reading
    );

  pushJobs.push(...metricJobs);

  return pushJobs;
}

export type { ReminderPushJob };