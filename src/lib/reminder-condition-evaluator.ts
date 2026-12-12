import type { Prisma } from "@/generated/prisma/client";

import {
  createReminderRecipients,
  createPengelolaBroadcastRecipients,
} from "@/lib/reminder-notifications";
import { createAutomaticFeederExecution } from "@/lib/iot/feeder-executions";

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
    deviceId: string | null;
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
  }
  | {
    source: "SCHEDULE_CLOCK";
    id: string;
    pondId: string;
    metricKey: "CLOCK";
    value: number;
    unit: string;
    measuredAt: Date;
  }
  | {
    source: "INVENTORY_STOCK";
    id: string;
    pondId: string | null;
    itemId: string;
    itemName: string;
    metricKey: string;
    value: number;
    threshold: number;
    unit: string;
    measuredAt: Date;
  };

export type ReminderPushJob = {
  userIds: string[];
  payload: WebPushPayload;
  eventId?: string;
  reason?: string;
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
  createdAt?: Date;
};

const CLOCK_METRIC_KEYS = [
  "TIME_OF_DAY",
  "DAY_OF_WEEK",
  "SCHEDULE_INTERVAL_DAYS",
  "SCHEDULE_WEEKLY",
  "SCHEDULE_DAILY",
  "SCHEDULE_MONTHLY",
] as const;

function isClockMetricKey(metricKey: string): boolean {
  return CLOCK_METRIC_KEYS.includes(metricKey as (typeof CLOCK_METRIC_KEYS)[number]);
}

const INVENTORY_STOCK_PREFIX = "INVENTORY_STOCK:";

function getInventoryItemId(metricKey: string): string | null {
  if (!metricKey.startsWith(INVENTORY_STOCK_PREFIX)) return null;
  const itemId = metricKey.slice(INVENTORY_STOCK_PREFIX.length);
  return itemId || null;
}

function getJakartaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

function getJakartaDayOrdinal(date: Date): number {
  const { year, month, day } = getJakartaDateParts(date);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function getJakartaWeekday(date: Date): number {
  const { year, month, day } = getJakartaDateParts(date);
  const sundayBased = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return sundayBased === 0 ? 7 : sundayBased;
}

type LatestReading = {
  id: string;
  value: number;
  unit: string;
  measuredAt: Date;
  threshold?: number;
  inventoryItemId?: string;
  inventoryItemName?: string;
  inventoryMinimumStock?: number;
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
  inventoryItemId?: string;
  inventoryItemName?: string;
  inventoryMinimumStock?: number;
};

async function getLatestConditionReading(
  tx: Prisma.TransactionClient,
  pondId: string,
  condition: ConditionLike,
  referenceTime = new Date(),
  incomingReading?: ReminderReadingContext
): Promise<LatestReading | null> {
  // Gunakan payload yang baru diterima sebagai sumber utama untuk kondisi
  // yang sedang dipicu. Jangan membaca ulang baris yang sama dari database:
  // pada request telemetry pertama setelah perangkat offline, mirror status
  // SQL bisa saja belum sempat berubah menjadi online.
  if (
    incomingReading?.source === "INVENTORY_STOCK" &&
    condition.source === "DEVICE_TELEMETRY" &&
    incomingReading.metricKey === condition.metricKey
  ) {
    return {
      id: incomingReading.id,
      value: incomingReading.value,
      unit: incomingReading.unit,
      measuredAt: incomingReading.measuredAt,
      threshold: incomingReading.threshold,
      inventoryItemId: incomingReading.itemId,
      inventoryItemName: incomingReading.itemName,
      inventoryMinimumStock: incomingReading.threshold,
    };
  }

  if (incomingReading && incomingReading.pondId === pondId) {
    if (
      condition.source === "WATER_QUALITY" &&
      incomingReading.source === "WATER_QUALITY" &&
      incomingReading.parameter === condition.parameter &&
      (!condition.deviceId || incomingReading.deviceId === condition.deviceId)
    ) {
      return {
        id: incomingReading.id,
        value: incomingReading.value,
        unit: incomingReading.unit,
        measuredAt: incomingReading.measuredAt,
      };
    }

    if (
      condition.source === "DEVICE_TELEMETRY" &&
      incomingReading.source === "DEVICE_TELEMETRY" &&
      incomingReading.deviceId === condition.deviceId &&
      incomingReading.metricKey === condition.metricKey
    ) {
      return {
        id: incomingReading.id,
        value: incomingReading.value,
        unit: incomingReading.unit,
        measuredAt: incomingReading.measuredAt,
      };
    }
  }

  if (condition.source === "WATER_QUALITY") {
    if (!condition.parameter) {
      return null;
    }

    const reading =
      await tx.waterQualityReading.findFirst({
        where: {
          pondId,
          parameter: condition.parameter,
          ...(condition.deviceId ? { deviceId: condition.deviceId } : {}),
        },

        orderBy: [
          { measuredAt: "desc" },
          { receivedAt: "desc" },
        ],
      });

    if (!reading) {
      return null;
    }
    if (reading.deviceId) {
      // Status online adalah status konektivitas saat ini, bukan validitas
      // pembacaan historis. Pembacaan yang sudah tersimpan tetap dapat dipakai
      // untuk mengevaluasi grup AND/OR selama perangkat masih aktif.
      const sourceDevice = await tx.device.findFirst({ where: { id: reading.deviceId, pondId, type: "SENSOR", isActive: true }, select: { id: true } });
      if (!sourceDevice) return null;
    }

    return {
      id: reading.id,
      value: Number(reading.value),
      unit: reading.unit,
      measuredAt: reading.measuredAt,
    };
  }

  const inventoryItemId = getInventoryItemId(condition.metricKey);
  if (condition.source === "DEVICE_TELEMETRY" && inventoryItemId) {
    const item = await tx.inventoryItem.findFirst({
      where: { id: inventoryItemId, isActive: true },
      select: { id: true, name: true, currentStock: true, minimumStock: true, unit: true, updatedAt: true },
    });
    if (!item) return null;
    const minimumStock = Number(item.minimumStock);
    return {
      id: `INVENTORY_STOCK:${item.id}:${item.updatedAt.getTime()}`,
      value: Number(item.currentStock),
      unit: item.unit,
      measuredAt: item.updatedAt,
      threshold: minimumStock,
      inventoryItemId: item.id,
      inventoryItemName: item.name,
      inventoryMinimumStock: minimumStock,
    };
  }

  // Jam/hari/jadwal adalah indikator virtual. Scheduler mengevaluasinya
  // setiap menit menggunakan zona waktu Asia/Jakarta tanpa membutuhkan deviceId.
  if (!condition.deviceId && isClockMetricKey(condition.metricKey)) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(referenceTime);
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
    const currentMinutes = hour * 60 + minute;
    const weekday = getJakartaWeekday(referenceTime);
    const { day: dayOfMonth } = getJakartaDateParts(referenceTime);

    if (condition.metricKey === "DAY_OF_WEEK") {
      return { id: `CLOCK:${referenceTime.toISOString()}:DAY_OF_WEEK`, value: weekday, unit: "hari", measuredAt: referenceTime };
    }

    if (condition.metricKey === "SCHEDULE_INTERVAL_DAYS") {
      const intervalDays = Number(condition.upperValue);
      const anchorDate = condition.createdAt ?? referenceTime;
      const elapsedDays = getJakartaDayOrdinal(referenceTime) - getJakartaDayOrdinal(anchorDate);
      if (!Number.isInteger(intervalDays) || intervalDays < 1 || elapsedDays < 0 || elapsedDays % intervalDays !== 0) {
        return null;
      }
    } else if (condition.metricKey === "SCHEDULE_WEEKLY") {
      if (weekday !== Number(condition.upperValue)) return null;
    } else if (condition.metricKey === "SCHEDULE_MONTHLY") {
      if (dayOfMonth !== Number(condition.upperValue)) return null;
    }

    return {
      id: `CLOCK:${referenceTime.toISOString()}:${condition.metricKey}`,
      value: currentMinutes,
      unit: "WIB",
      measuredAt: referenceTime,
    };
  }
  if (!condition.deviceId) return null;
  const sourceDevice = await tx.device.findFirst({ where: { id: condition.deviceId, pondId, isActive: true }, select: { id: true } });
  if (!sourceDevice) return null;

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
      reading.parameter === condition.parameter &&
      (!condition.deviceId || reading.deviceId === condition.deviceId)
    );
  }

  if (reading.source === "INVENTORY_STOCK") {
    return condition.source === "DEVICE_TELEMETRY" && !condition.deviceId &&
      condition.metricKey === reading.metricKey;
  }

  if (reading.source === "SCHEDULE_CLOCK") {
    return condition.source === "DEVICE_TELEMETRY" && !condition.deviceId &&
      isClockMetricKey(condition.metricKey);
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

function getJakartaClockKey(date: Date, includeMinute: boolean): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(includeMinute ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const } : {}),
  }).format(date).replace(/, /g, "T").replace(/:/g, "-");
}

function formatConditionValue(condition: EvaluatedCondition): string {
  if (condition.observedValue === null) return "belum tersedia";
  if (condition.label === "Jam") {
    const minutes = Math.round(condition.observedValue);
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }
  if (condition.label === "Hari") {
    return ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][Math.round(condition.observedValue)] ?? String(condition.observedValue);
  }
  if (condition.inventoryItemId) {
    const operatorLabels: Record<string, string> = {
      LT: "<",
      LTE: "≤",
      GT: ">",
      GTE: "≥",
      EQ: "=",
      NEQ: "≠",
      BETWEEN: "antara",
      OUTSIDE_RANGE: "di luar rentang",
    };
    const unit = condition.unit ?? "";
    const lowerBound = `${condition.threshold} ${unit}`.trim();
    const range = condition.upperThreshold === null
      ? lowerBound
      : `${lowerBound} dan ${condition.upperThreshold} ${unit}`.trim();
    return `${condition.observedValue} ${unit} (kondisi ${operatorLabels[condition.operator] ?? condition.operator} ${range})`.trim();
  }
  return `${condition.observedValue} ${condition.unit ?? ""}`.trim();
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
      ...(onlyRuleId
        ? { id: onlyRuleId }
        : reading.source === "INVENTORY_STOCK"
          ? { conditionGroups: { some: { conditions: { some: { source: "DEVICE_TELEMETRY", metricKey: reading.metricKey } } } } }
          : { pondId: reading.pondId }),
    },

    include: {
      assignedTo: {
        select: {
          name: true,
        },
      },
      pond: {
        select: {
          name: true,
        },
      },
      feederDevice: {
        select: {
          id: true,
          deviceCode: true,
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

  if (rules.length === 0) {
    console.warn("REMINDER_EVALUATION_NO_ACTIVE_RULE", {
      pondId: reading.pondId,
      source: reading.source,
      parameter: reading.source === "WATER_QUALITY" ? reading.parameter : undefined,
      deviceId: reading.source === "DEVICE_TELEMETRY" ? reading.deviceId : undefined,
      metricKey: reading.source === "DEVICE_TELEMETRY" || reading.source === "INVENTORY_STOCK" ? reading.metricKey : undefined,
    });
  }

  for (const rule of rules) {
    if (!rule.conditionGroups.some((group) => group.conditions.length > 0)) {
      console.warn("REMINDER_RULE_HAS_NO_CONDITIONS", {
        ruleId: rule.id,
        ruleName: rule.name,
        pondId: rule.pondId,
      });
      continue;
    }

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
            rule.pondId ?? "",
            condition,
            reading.source === "SCHEDULE_CLOCK" ? reading.measuredAt : new Date(),
            reading
          );

        // Nilai ambang dan operator stok mengikuti konfigurasi kondisi,
        // bukan minimumStock pada master persediaan.
        const threshold = Number(String(condition.value));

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
              ? condition.parameter === "PH" ? "pH Air" : condition.parameter === "TEMPERATURE" ? "Suhu Air" : "TDS"
              : getInventoryItemId(condition.metricKey) ? `Stok ${latest?.inventoryItemName ?? "Persediaan"}` : condition.metricKey === "TIME_OF_DAY" || condition.metricKey.startsWith("SCHEDULE_") ? "Jam" : condition.metricKey === "DAY_OF_WEEK" ? "Hari" : condition.metricKey === "HOPPER_REMAINING_PERCENT" ? "Persentase Sisa Pakan Feeder" : condition.metricKey,

          source: condition.source,

          operator: condition.operator,

          threshold,

          upperThreshold,

          observedValue: latest?.value ?? null,

          unit: latest?.unit ?? condition.unit,

          readingId: latest?.id ?? null,

          matched,
          ...(latest?.inventoryItemId ? { inventoryItemId: latest.inventoryItemId } : {}),
          ...(latest?.inventoryItemName ? { inventoryItemName: latest.inventoryItemName } : {}),
          ...(latest?.inventoryMinimumStock !== undefined ? { inventoryMinimumStock: latest.inventoryMinimumStock } : {}),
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
      console.info("REMINDER_RULE_NOT_MATCHED", {
        ruleId: rule.id,
        ruleName: rule.name,
        pondId: reading.pondId,
        source: reading.source,
        readingId: reading.id,
        evaluatedGroups: evaluatedGroups.map((group) => ({
          groupLabel: group.label,
          logicOperator: group.logicOperator,
          matched: group.matched,
          conditions: group.conditions.map((condition) => ({
            label: condition.label,
            operator: condition.operator,
            threshold: condition.threshold,
            observedValue: condition.observedValue,
            matched: condition.matched,
          })),
        })),
      });
      continue;
    }

    // Event idempotency is per source reading. Every newly persisted abnormal
    // reading creates its own event; retries of the same reading are blocked
    // by the unique eventKey. This matches the confirmed FR-2 requirement.

    const matchedDetails = evaluatedGroups
      .flatMap((group) => group.conditions)
      .filter((condition) => condition.matched)
      .map(
        (condition) =>
          `${condition.label}: ${formatConditionValue(condition)}`
      )
      .join(", ");

    const inventoryTriggerCondition = evaluatedGroups
      .flatMap((group) => group.conditions)
      .find((condition) => condition.matched && condition.inventoryItemId);
    const isInventoryEvent = Boolean(inventoryTriggerCondition);
    const pondLabel = rule.pond?.name ?? "";

    const reason = [
      pondLabel,
      rule.name,
      matchedDetails,
    ]
      .filter(Boolean)
      .join(" - ");

    const triggerConditionSnapshot = {
      logicBetweenGroups: rule.logicBetweenGroups,

      groups: evaluatedGroups,
    } as Prisma.InputJsonValue;

    const hasClockCondition = rule.conditionGroups.some((group) => group.conditions.some((condition) => condition.source === "DEVICE_TELEMETRY" && !condition.deviceId && isClockMetricKey(condition.metricKey)));
    const exactTimeCondition = rule.conditionGroups.some((group) => group.conditions.some((condition) => (condition.metricKey === "TIME_OF_DAY" || condition.metricKey.startsWith("SCHEDULE_")) && condition.operator === "EQ"));
    const eventKey = isInventoryEvent && reading.source === "INVENTORY_STOCK"
      ? `INVENTORY_LOW:${rule.id}:${inventoryTriggerCondition?.inventoryItemId}:${reading.id}`
      : reading.source === "SCHEDULE_CLOCK"
        ? `TIME_RULE:${rule.id}:${getJakartaClockKey(reading.measuredAt, exactTimeCondition)}`
        : hasClockCondition && exactTimeCondition
          ? `TIME_RULE:${rule.id}:${getJakartaClockKey(reading.measuredAt, true)}`
          : `DEVICE_METRIC:${rule.id}:${reading.id}`;

    const event =
      await tx.reminderEvent.upsert({
        where: {
          eventKey,
        },

        create: {
          eventKey,

          ruleId: rule.id,

          triggerType: isInventoryEvent ? "INVENTORY_LOW" : reading.source === "SCHEDULE_CLOCK" ? "MAINTENANCE_SCHEDULE" : "DEVICE_METRIC",

          pondId: rule.pondId,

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

          triggerItemId: inventoryTriggerCondition?.inventoryItemId ?? null,
          triggerItemNameSnapshot: inventoryTriggerCondition?.inventoryItemName ?? null,
          inventoryStockSnapshot: inventoryTriggerCondition?.observedValue ?? null,
          inventoryMinimumSnapshot: inventoryTriggerCondition?.inventoryMinimumStock ?? null,
          inventoryUnitSnapshot: inventoryTriggerCondition?.unit ?? null,

          triggerConditionSnapshot,

          actionModeSnapshot: rule.actionMode,

          instructionSnapshot: rule.instruction,
          // Simpan nama tindakan sebagai snapshot agar form aktivitas dari
          // pengingat menampilkan judul yang sama dengan aturan pemicunya.
          maintenanceTaskSnapshot: rule.maintenanceTask ?? rule.name,

          assignedToNameSnapshot:
            rule.assignedTo?.name ?? null,

          feederDeviceIdSnapshot: rule.feederDevice?.id ?? null,
          feederDeviceCodeSnapshot: rule.feederDevice?.deviceCode ?? null,
          feederDeviceNameSnapshot: rule.feederDevice?.name ?? null,

          reason,

          occurredAt: reading.measuredAt,
        },

        update: {},
      });

    const recipientIds = isInventoryEvent
      ? await createPengelolaBroadcastRecipients(tx, event.id, rule.id)
      : await createReminderRecipients(tx, event.id, rule.id, {
        assignedToId: rule.assignedToId,
        createdById: rule.createdById,
        actionMode: rule.actionMode,
      });

    // Kondisi persediaan selalu ditangani Pengelola, bukan perintah feeder.
    const automaticExecution = isInventoryEvent
      ? { activityId: null }
      : await createAutomaticFeederExecution(tx, {
        eventId: event.id,
        ruleId: rule.id,
        occurredAt: reading.measuredAt,
        reason: event.reason,
      });
    const followUpUrl = automaticExecution.activityId
      ? `/activities/new?activityId=${encodeURIComponent(automaticExecution.activityId)}`
      : `/activities/new?reminderEventId=${encodeURIComponent(event.id)}`;

    console.info("REMINDER_EVENT_EVALUATED", {
      eventId: event.id,
      eventKey,
      ruleId: rule.id,
      ruleName: rule.name,
      source: reading.source,
      readingId: reading.id,
      recipientIds,
    });

    if (recipientIds.length > 0) {
      pushJobs.push({
        userIds: recipientIds,

        eventId: event.id,
        reason: event.reason,
        payload: {
          title: isInventoryEvent ? "SMART-POND - Pengingat Persediaan" : "Pengingat Kondisi Perangkat",

          body: event.reason.slice(0, 180),

          url: followUpUrl,

          tag: `reminder-${event.id}`,
        },
      });
    }
  }

  return pushJobs;
}

export async function evaluateInventoryStockTransition(
  tx: Prisma.TransactionClient,
  input: {
    item: { id: string; name: string; unit: string; minimumStock: number };
    afterStock: number;
    transitionId: string;
  }
): Promise<ReminderPushJob[]> {
  return evaluateDeviceMetricRules(tx, {
    source: "INVENTORY_STOCK",
    id: input.transitionId,
    pondId: null,
    itemId: input.item.id,
    itemName: input.item.name,
    metricKey: `${INVENTORY_STOCK_PREFIX}${input.item.id}`,
    value: input.afterStock,
    threshold: input.item.minimumStock,
    unit: input.item.unit,
    measuredAt: new Date(),
  });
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
    rule.triggerType !== "DEVICE_METRIC"
  ) {
    return [];
  }

  // Ambil pembacaan terbaru dari setiap kondisi, lalu gunakan yang paling
  // baru sebagai pemicu evaluasi. Evaluator utama tetap membaca ulang setiap
  // kondisi agar logika AND/OR diterapkan pada nilai terbaru masing-masing.
  const candidates: ReminderReadingContext[] = [];

  for (const group of rule.conditionGroups) {
    for (const condition of group.conditions) {
      const inventoryItemId = getInventoryItemId(condition.metricKey);
      if (inventoryItemId) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: inventoryItemId, isActive: true },
          select: { id: true, name: true, currentStock: true, minimumStock: true, unit: true, updatedAt: true },
        });
        if (item) {
          candidates.push({
            source: "INVENTORY_STOCK",
            id: `INITIAL:${item.id}:${item.updatedAt.getTime()}`,
            pondId: rule.pondId,
            itemId: item.id,
            itemName: item.name,
            metricKey: condition.metricKey,
            value: Number(item.currentStock),
            threshold: Number(item.minimumStock),
            unit: item.unit,
            measuredAt: item.updatedAt,
          });
        }
      } else if (
        rule.pondId && condition.source === "WATER_QUALITY" &&
        condition.parameter
      ) {
        const latest = await tx.waterQualityReading.findFirst({
          where: {
            pondId: rule.pondId,
            parameter: condition.parameter,
            ...(condition.deviceId ? { deviceId: condition.deviceId } : {}),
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
            deviceId: latest.deviceId,
            parameter: latest.parameter,
            value: Number(latest.value),
            unit: latest.unit,
            measuredAt: latest.measuredAt,
          });
        }
      } else if (
        rule.pondId && condition.source === "DEVICE_TELEMETRY" &&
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

/**
 * Called by /api/cron/reminders once per minute. Evaluates rules containing
 * virtual Jam/Hari and recurring schedule indicators, including combinations
 * with the latest water quality and feeder telemetry values. Event idempotency
 * is keyed to the local trigger minute for clock-based rules.
 */
export async function evaluateTimeBasedReminderRules(
  tx: Prisma.TransactionClient,
  now = new Date()
): Promise<ReminderPushJob[]> {
  const rules = await tx.reminderRule.findMany({
    where: {
      isActive: true,
      triggerType: "DEVICE_METRIC",
      conditionGroups: {
        some: {
          conditions: {
            some: {
              source: "DEVICE_TELEMETRY",
              deviceId: null,
              metricKey: { in: [...CLOCK_METRIC_KEYS] },
            },
          },
        },
      },
    },
    select: { id: true, pondId: true },
    take: 200,
  });

  const jobs: ReminderPushJob[] = [];
  for (const rule of rules) {
    jobs.push(...await evaluateDeviceMetricRules(tx, {
      source: "SCHEDULE_CLOCK",
      id: `CLOCK:${now.toISOString()}`,
      pondId: rule.pondId ?? "",
      metricKey: "CLOCK",
      value: 0,
      unit: "",
      measuredAt: now,
    }, rule.id));
  }
  return jobs;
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
        select: { name: true },
      },
      feederDevice: {
        select: { id: true, deviceCode: true, name: true },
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

    if (!below && !above) continue;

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
          // Simpan nama tindakan sebagai snapshot agar form aktivitas dari
          // pengingat menampilkan judul yang sama dengan aturan pemicunya.
          maintenanceTaskSnapshot: rule.maintenanceTask ?? rule.name,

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
        rule.id,
        {
          assignedToId: rule.assignedToId,
          createdById: rule.createdById,
          actionMode: rule.actionMode,
        }
      );

    const automaticExecution = await createAutomaticFeederExecution(tx, {
      eventId: event.id,
      ruleId: rule.id,
      occurredAt: reading.measuredAt,
      reason: event.reason,
    });
    const followUpUrl = automaticExecution.activityId
      ? `/activities/new?activityId=${encodeURIComponent(automaticExecution.activityId)}`
      : `/activities/new?reminderEventId=${encodeURIComponent(event.id)}`;

    if (recipientIds.length > 0) {
      pushJobs.push({
        userIds: recipientIds,

        payload: {
          title:
            "Pengingat Kualitas Air",

          body: event.reason.slice(0, 180),

          url: followUpUrl,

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

