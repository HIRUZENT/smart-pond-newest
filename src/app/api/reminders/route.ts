import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { evaluateReminderRuleAgainstLatestReadings } from "@/lib/reminder-condition-evaluator";
import { sendPushToUsers } from "@/lib/web-push";

const TRIGGER_TYPES = [
  "WATER_QUALITY",
  "DEVICE_METRIC",
  "MAINTENANCE_SCHEDULE",
  "INVENTORY_LOW",
] as const;

const ACTION_MODES = ["MANUAL", "AUTOMATIC", "BOTH"] as const;
const PARAMETERS = ["PH", "TEMPERATURE", "TDS"] as const;
const LOGIC_OPERATORS = ["AND", "OR"] as const;
const CONDITION_OPERATORS = [
  "LT", "LTE", "GT", "GTE", "EQ", "NEQ", "BETWEEN", "OUTSIDE_RANGE",
] as const;
const CONDITION_SOURCES = ["WATER_QUALITY", "DEVICE_TELEMETRY"] as const;

type ReminderConditionInput = {
  source: (typeof CONDITION_SOURCES)[number];
  parameter?: (typeof PARAMETERS)[number] | null;
  deviceId?: string | null;
  metricKey?: string | null;
  operator: (typeof CONDITION_OPERATORS)[number];
  value: number | string;
  upperValue?: number | string | null;
  unit?: string | null;
};

type ReminderConditionGroupInput = {
  label?: string | null;
  groupOrder?: number | string | null;
  logicOperator?: (typeof LOGIC_OPERATORS)[number];
  conditions: ReminderConditionInput[];
};

function isFiniteNumber(value: unknown): boolean {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return false;
  }

  if (
    typeof value === "string" &&
    value.trim() === ""
  ) {
    return false;
  }

  return Number.isFinite(Number(value));
}

export async function GET() {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const data = await prisma.reminderRule.findMany({
    include: {
      pond: {
        select: {
          id: true,
          name: true,
          description: true,
        },
      },
      triggerItem: {
        select: { id: true, name: true, currentStock: true, minimumStock: true, unit: true },
      },
      feederDevice: {
        select: { id: true, name: true, deviceCode: true, isActive: true },
      },
      feedItem: {
        select: { id: true, name: true, unit: true, currentStock: true },
      },
      assignedTo: { select: { id: true, name: true, email: true } },
      conditionGroups: {
        include: { conditions: true },
        orderBy: { groupOrder: "asc" },
      },
      inventoryActions: {
        include: {
          item: { select: { id: true, name: true, unit: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      _count: { select: { events: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ success: true, data });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return apiError("Data pengingat tidak valid.");
  }

  const name = String(body.name ?? "").trim();
  const triggerType = body.triggerType;
  const actionMode = body.actionMode ?? "MANUAL";

  if (
    !name ||
    !TRIGGER_TYPES.includes(triggerType) ||
    !ACTION_MODES.includes(actionMode)
  ) {
    return apiError("Nama, jenis pemicu, dan mode tindakan wajib valid.");
  }

  const pondId = body.pondId ? String(body.pondId) : null;
  const assignedToId = body.assignedToId ? String(body.assignedToId) : null;

  if (pondId) {
    const pond = await prisma.pond.findFirst({
      where: { id: pondId, isActive: true },
      select: { id: true },
    });
    if (!pond) return apiError("Kolam tidak ditemukan atau sudah nonaktif.");
  }

  if (assignedToId) {
    const assignee = await prisma.user.findFirst({
      where: { id: assignedToId, isActive: true },
      select: { id: true },
    });
    if (!assignee) return apiError("Pelaksana tugas tidak ditemukan atau sudah nonaktif.");
  }


  if (triggerType === "WATER_QUALITY") {
    if (!pondId || !PARAMETERS.includes(body.parameter)) {
      return apiError(
        "Kolam dan parameter kualitas air wajib dipilih."
      );
    }

    const hasMinimum =
      body.minimumValue != null &&
      body.minimumValue !== "";

    const hasMaximum =
      body.maximumValue != null &&
      body.maximumValue !== "";

    if (!hasMinimum && !hasMaximum) {
      return apiError(
        "Minimal satu batas kualitas air harus diisi."
      );
    }

    if (
      (hasMinimum && !isFiniteNumber(body.minimumValue)) ||
      (hasMaximum && !isFiniteNumber(body.maximumValue))
    ) {
      return apiError(
        "Batas kualitas air harus berupa angka yang valid."
      );
    }

    if (
      hasMinimum &&
      hasMaximum &&
      Number(body.minimumValue) > Number(body.maximumValue)
    ) {
      return apiError(
        "Batas minimum tidak boleh lebih besar dari batas maksimum."
      );
    }
  }


  if (triggerType === "MAINTENANCE_SCHEDULE") {
    if (!body.maintenanceTask || !body.scheduledAt) {
      return apiError("Nama kegiatan dan jadwal wajib diisi.");
    }
    if (Number.isNaN(new Date(body.scheduledAt).getTime())) {
      return apiError("Tanggal jadwal tidak valid.");
    }
  }

  if (triggerType === "INVENTORY_LOW") {
    if (!body.triggerItemId) return apiError("Barang pemicu stok minimum wajib dipilih.");
    const triggerItem = await prisma.inventoryItem.findFirst({
      where: { id: String(body.triggerItemId), isActive: true },
      select: { id: true },
    });
    if (!triggerItem) return apiError("Barang pemicu tidak ditemukan atau sudah nonaktif.");
  }

  const conditionGroups = Array.isArray(body.conditionGroups) ? body.conditionGroups : [];
  const inventoryActions = Array.isArray(body.inventoryActions) ? body.inventoryActions : [];

  if (triggerType === "DEVICE_METRIC") {
    if (!pondId) return apiError("Kolam sasaran wajib dipilih.");
    if (!assignedToId) return apiError("Pelaksana tugas wajib dipilih.");
    if (!String(body.instruction ?? "").trim()) {
      return apiError("Catatan / instruksi prosedur standar wajib diisi.");
    }
    if (conditionGroups.length === 0) {
      return apiError("Minimal satu grup kondisi parameter harus dibuat.");
    }
    if (body.logicBetweenGroups && !LOGIC_OPERATORS.includes(body.logicBetweenGroups)) {
      return apiError("Logika antargrup harus DAN atau ATAU.");
    }

    const deviceIds = new Set<string>();

    for (const [groupIndex, group] of conditionGroups.entries()) {
      if (!LOGIC_OPERATORS.includes(group.logicOperator ?? "AND")) {
        return apiError(`Logika pada Grup ${groupIndex + 1} tidak valid.`);
      }
      if (!Array.isArray(group.conditions) || group.conditions.length === 0) {
        return apiError(`Grup ${groupIndex + 1} minimal memiliki satu indikator.`);
      }

      for (const [conditionIndex, condition] of group.conditions.entries()) {
        const prefix = `Indikator ${conditionIndex + 1} pada Grup ${groupIndex + 1}`;
        if (!CONDITION_SOURCES.includes(condition.source)) {
          return apiError(`${prefix}: sumber indikator tidak valid.`);
        }
        if (!CONDITION_OPERATORS.includes(condition.operator)) {
          return apiError(`${prefix}: operator tidak valid.`);
        }
        if (!isFiniteNumber(condition.value)) {
          return apiError(`${prefix}: nilai ambang harus berupa angka.`);
        }
        if (
          ["BETWEEN", "OUTSIDE_RANGE"].includes(condition.operator) &&
          !isFiniteNumber(condition.upperValue)
        ) {
          return apiError(`${prefix}: batas nilai kedua wajib diisi.`);
        }

        if (condition.source === "WATER_QUALITY") {
          if (!PARAMETERS.includes(condition.parameter)) {
            return apiError(`${prefix}: parameter kualitas air tidak valid.`);
          }
        } else {
          if (!condition.deviceId || !String(condition.metricKey ?? "").trim()) {
            return apiError(`${prefix}: perangkat dan metric key wajib diisi.`);
          }
          deviceIds.add(String(condition.deviceId));
        }
      }
    }

    if (deviceIds.size > 0) {
      const matchingDevices = await prisma.device.findMany({
        where: {
          id: { in: [...deviceIds] },
          isActive: true,
          pondId,
        },
        select: { id: true },
      });
      if (matchingDevices.length !== deviceIds.size) {
        return apiError("Salah satu perangkat tidak aktif atau bukan milik kolam yang dipilih.");
      }
    }
  }

  const normalizedInventoryActions: {
    itemId: string;
    direction: "IN" | "OUT";
    quantity: number;
    unitSnapshot: string;
  }[] = [];

  for (const [index, action] of inventoryActions.entries()) {
    if (!["IN", "OUT"].includes(action.direction)) {
      return apiError(`Jenis alokasi barang ke-${index + 1} tidak valid.`);
    }
    if (!action.itemId || !isFiniteNumber(action.quantity) || Number(action.quantity) <= 0) {
      return apiError(`Barang dan jumlah pada alokasi ke-${index + 1} harus valid.`);
    }

    const item = await prisma.inventoryItem.findFirst({
      where: { id: String(action.itemId), isActive: true },
      select: { id: true, unit: true },
    });
    if (!item) return apiError(`Barang pada alokasi ke-${index + 1} tidak ditemukan atau nonaktif.`);

    normalizedInventoryActions.push({
      itemId: item.id,
      direction: action.direction,
      quantity: Number(action.quantity),
      unitSnapshot: item.unit,
    });
  }

  const plannedIterationCount = Number(body.plannedIterationCount ?? 1);
  if (!Number.isInteger(plannedIterationCount) || plannedIterationCount < 1) {
    return apiError("Jumlah iterasi pelaksanaan minimal 1.");
  }

  if (actionMode !== "MANUAL") {
    if (!body.feederDeviceId || !body.feedItemId || !body.throwCount) {
      return apiError("Perangkat feeder, pakan, dan jumlah lemparan wajib diisi untuk tindakan otomatis.");
    }
  }

  const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;
  if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
    return apiError("Tanggal jadwal tidak valid.");
  }

  const data = await prisma.reminderRule.create({
    data: {
      name,
      triggerType,
      actionMode,
      pondId,
      parameter: body.parameter || null,
      minimumValue:
        body.minimumValue == null || body.minimumValue === ""
          ? null
          : Number(body.minimumValue),
      maximumValue:
        body.maximumValue == null || body.maximumValue === ""
          ? null
          : Number(body.maximumValue),
      triggerItemId: body.triggerItemId || null,
      maintenanceTask: body.maintenanceTask || null,
      scheduledAt,
      nextRunAt: scheduledAt,
      scheduleTimezone: body.scheduleTimezone || "Asia/Jakarta",
      repeatIntervalMinutes: body.repeatIntervalMinutes
        ? Number(body.repeatIntervalMinutes)
        : null,
      instruction: body.instruction || null,
      assignedToId,
      plannedIterationCount,
      feederDeviceId: body.feederDeviceId || null,
      feedItemId: body.feedItemId || null,
      throwCount: body.throwCount ? Number(body.throwCount) : null,
      logicBetweenGroups: body.logicBetweenGroups || "AND",
      createdById: auth.context.user.id,

      ...(triggerType === "DEVICE_METRIC"
        ? {
          conditionGroups: {
            create: conditionGroups.map((group: ReminderConditionGroupInput, groupIndex: number) => ({
              label: group.label || `Grup ${groupIndex + 1}`,
              groupOrder: Number(group.groupOrder ?? groupIndex + 1),
              logicOperator: group.logicOperator || "AND",
              conditions: {
                create: group.conditions.map((condition: ReminderConditionInput) => ({
                  source: condition.source,
                  parameter: condition.source === "WATER_QUALITY" ? condition.parameter ?? null : null,
                  deviceId: condition.source === "DEVICE_TELEMETRY" ? condition.deviceId ?? null : null,
                  metricKey:
                    condition.source === "WATER_QUALITY"
                      ? condition.parameter ?? ""
                      : String(condition.metricKey ?? "").trim(),
                  operator: condition.operator,
                  value: Number(condition.value),
                  upperValue:
                    condition.upperValue == null || condition.upperValue === ""
                      ? null
                      : Number(condition.upperValue),
                  unit: condition.unit || null,
                })),
              },
            })),
          },
        }
        : {}),

      ...(normalizedInventoryActions.length > 0
        ? {
          inventoryActions: {
            create: normalizedInventoryActions,
          },
        }
        : {}),
    },
    include: {
      conditionGroups: { include: { conditions: true } },
      inventoryActions: { include: { item: true } },
    },
  });

  // Evaluasi kondisi DEVICE_METRIC terhadap data terakhir yang sudah tersimpan.
  // Dengan demikian aturan yang dibuat setelah pembacaan sensor tetap langsung diuji.
  let evaluationError = false;
  const pushJobs =
    triggerType === "DEVICE_METRIC"
      ? await prisma
          .$transaction((tx) =>
            evaluateReminderRuleAgainstLatestReadings(tx, data.id)
          )
          .catch((error) => {
            evaluationError = true;
            console.error("[REMINDER_INITIAL_EVALUATION_ERROR]", error);
            return [];
          })
      : [];

  let pushSent = 0;
  let pushFailed = 0;

  for (const job of pushJobs) {
    try {
      const result = await sendPushToUsers(job.userIds, job.payload);
      pushSent += result.sent;
      pushFailed += result.failed;
    } catch (error) {
      pushFailed += job.userIds.length;
      console.error("[REMINDER_CREATE_PUSH_ERROR]", error);
    }
  }

  return NextResponse.json(
    {
      success: true,
      data,
      evaluation: {
        attempted: triggerType === "DEVICE_METRIC",
        error: evaluationError,
      },
      notifications: {
        jobs: pushJobs.length,
        sent: pushSent,
        failed: pushFailed,
      },
    },
    { status: 201 }
  );
}
