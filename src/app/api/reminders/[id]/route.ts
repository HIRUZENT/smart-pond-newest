
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { evaluateReminderRuleAgainstLatestReadings } from "@/lib/reminder-condition-evaluator";
import { sendPushToUsers } from "@/lib/web-push";
import { isDevicePresenceOnline, readDevicePresence } from "@/lib/iot/firebase-admin";
import { dispatchPendingFeederExecutions } from "@/lib/iot/feeder-executions";
import type { Prisma } from "@/generated/prisma/client";

// ======================================================
// TYPES & CONSTANTS
// ======================================================

type Ctx = {
  params: Promise<{
    id: string;
  }>;
};

const ACTION_MODES = [
  "MANUAL",
  "AUTOMATIC",
  "BOTH",
] as const;

const WATER_PARAMETERS = ["PH", "TEMPERATURE", "TDS"] as const;
const OPERATORS = ["LT", "LTE", "GT", "GTE", "EQ", "NEQ", "BETWEEN", "OUTSIDE_RANGE"] as const;
const EXPENSE_DIRECTIONS = ["IN", "OUT"] as const;
const VIRTUAL_METRICS = ["TIME_OF_DAY", "DAY_OF_WEEK", "SCHEDULE_INTERVAL_DAYS", "SCHEDULE_WEEKLY", "SCHEDULE_DAILY", "SCHEDULE_MONTHLY"] as const;
const FEEDER_METRICS = ["HOPPER_REMAINING_PERCENT"] as const;
const INVENTORY_STOCK_PREFIX = "INVENTORY_STOCK:";
const TIME_ZONE = "Asia/Jakarta";

type JsonObject = Record<string, unknown>;
type WaterParameter = (typeof WATER_PARAMETERS)[number];
type Operator = (typeof OPERATORS)[number];
type ConditionInput = {
  source: "WATER_QUALITY" | "DEVICE_TELEMETRY";
  parameter?: WaterParameter | null;
  deviceId?: string | null;
  metricKey: string;
  operator: Operator;
  value: number;
  upperValue?: number | null;
  unit?: string | null;
};
type ConditionGroupInput = {
  label?: string;
  groupOrder?: number;
  logicOperator?: "AND" | "OR";
  conditions: ConditionInput[];
};
type InventoryActionInput = {
  direction: (typeof EXPENSE_DIRECTIONS)[number];
  itemId: string;
  quantity: number;
};

// ======================================================
// HELPER
// ======================================================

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

function normalizeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  return Number(value);
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateConditionGroups(
  raw: unknown
): { groups: ConditionGroupInput[]; hasClockCondition: boolean; waterConditions: ConditionInput[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 10) {
    return { error: "Minimal satu grup dan maksimal 10 grup kondisi harus dikonfigurasi." };
  }

  const groups: ConditionGroupInput[] = [];
  const waterConditions: ConditionInput[] = [];
  const seenWater = new Set<string>();
  let hasClockCondition = false;

  for (const [groupIndex, rawGroup] of raw.entries()) {
    if (!isObject(rawGroup) || !Array.isArray(rawGroup.conditions) || rawGroup.conditions.length === 0 || rawGroup.conditions.length > 20) {
      return { error: `Grup ${groupIndex + 1} harus memiliki 1 sampai 20 indikator.` };
    }

    const conditions: ConditionInput[] = [];
    for (const [conditionIndex, rawCondition] of rawGroup.conditions.entries()) {
      const prefix = `Indikator ${conditionIndex + 1} pada grup ${groupIndex + 1}`;
      if (!isObject(rawCondition) || !["WATER_QUALITY", "DEVICE_TELEMETRY"].includes(String(rawCondition.source))) {
        return { error: `${prefix}: sumber indikator tidak valid.` };
      }
      if (!OPERATORS.includes(rawCondition.operator as Operator) || !isFiniteNumber(rawCondition.value)) {
        return { error: `${prefix}: operator atau nilai tidak valid.` };
      }

      const operator = rawCondition.operator as Operator;
      const value = Number(rawCondition.value);
      const upperValue = rawCondition.upperValue == null ? null : Number(rawCondition.upperValue);
      if (["BETWEEN", "OUTSIDE_RANGE"].includes(operator) && (!isFiniteNumber(rawCondition.upperValue) || !Number.isFinite(upperValue) || upperValue === null || value >= upperValue)) {
        return { error: `${prefix}: nilai batas kedua harus valid dan lebih besar dari nilai pertama.` };
      }

      const source = rawCondition.source as ConditionInput["source"];
      const metricKey = typeof rawCondition.metricKey === "string" ? rawCondition.metricKey.trim() : "";
      const parameter = rawCondition.parameter as WaterParameter | null | undefined;
      const deviceId = typeof rawCondition.deviceId === "string" && rawCondition.deviceId ? rawCondition.deviceId : null;
      const unit = typeof rawCondition.unit === "string" ? rawCondition.unit : null;

      if (source === "WATER_QUALITY") {
        if (!WATER_PARAMETERS.includes(parameter as WaterParameter) || metricKey !== parameter) {
          return { error: `${prefix}: indikator kualitas air hanya pH, suhu, atau TDS.` };
        }
        if (!deviceId) return { error: `${prefix}: pilih perangkat sensor untuk parameter kualitas air.` };
        const valueDecimals = String(rawCondition.value).split(".")[1]?.length ?? 0;
        const upperDecimals = rawCondition.upperValue == null ? 0 : String(rawCondition.upperValue).split(".")[1]?.length ?? 0;
        if (valueDecimals > 2 || upperDecimals > 2) {
          return { error: `${prefix}: ambang batas sensor maksimal dua angka di belakang koma agar sama dengan konfigurasi FR-7.` };
        }
        if (seenWater.has(parameter as string)) {
          return { error: `${prefix}: parameter kualitas air yang sama hanya boleh dipakai sekali dalam satu aturan.` };
        }
        seenWater.add(parameter as string);
        const condition = { source, parameter: parameter as WaterParameter, deviceId, metricKey, operator, value, upperValue, unit };
        conditions.push(condition);
        waterConditions.push(condition);
      } else if (source !== "DEVICE_TELEMETRY") {
        return { error: `${prefix}: sumber indikator tidak valid.` };
      } else if (metricKey.startsWith(INVENTORY_STOCK_PREFIX)) {
        const itemId = metricKey.slice(INVENTORY_STOCK_PREFIX.length);
        const valueDecimals = String(rawCondition.value).split(".")[1]?.length ?? 0;
        const upperDecimals = rawCondition.upperValue == null ? 0 : String(rawCondition.upperValue).split(".")[1]?.length ?? 0;
        if (!itemId || deviceId || value < 0 || (upperValue !== null && upperValue < 0) || valueDecimals > 3 || upperDecimals > 3) {
          return { error: `${prefix}: indikator stok harus memilih barang aktif, tidak terikat perangkat, dan menggunakan nilai stok nonnegatif maksimal tiga angka desimal.` };
        }
        conditions.push({ source, parameter: null, deviceId: null, metricKey, operator, value, upperValue, unit });
      } else if (VIRTUAL_METRICS.includes(metricKey as (typeof VIRTUAL_METRICS)[number])) {
        if (deviceId) return { error: `${prefix}: indikator waktu/hari tidak boleh terikat ke perangkat.` };
        hasClockCondition = true;
        if (metricKey === "TIME_OF_DAY" && (!Number.isInteger(value) || value < 0 || value > 1439 || (upperValue !== null && (!Number.isInteger(upperValue) || upperValue > 1439)))) {
          return { error: `${prefix}: nilai jam harus berada pada rentang 00:00–23:59.` };
        }
        if (metricKey === "DAY_OF_WEEK" && (!Number.isInteger(value) || value < 1 || value > 7 || !["EQ", "NEQ"].includes(operator))) {
          return { error: `${prefix}: hari menggunakan pilihan Senin–Minggu dan operator = atau ≠.` };
        }
        if (metricKey.startsWith("SCHEDULE_")) {
          if (operator !== "EQ" || !Number.isInteger(value) || value < 0 || value > 1439) {
            return { error: `${prefix}: jadwal harus menggunakan operator = dan jam 00:00–23:59.` };
          }
          if (metricKey === "SCHEDULE_INTERVAL_DAYS" && (upperValue === null || !Number.isInteger(upperValue) || upperValue < 1 || upperValue > 365)) {
            return { error: `${prefix}: interval jadwal harus berupa bilangan bulat 1–365 hari.` };
          }
          if (metricKey === "SCHEDULE_WEEKLY" && (upperValue === null || !Number.isInteger(upperValue) || upperValue < 1 || upperValue > 7)) {
            return { error: `${prefix}: hari jadwal mingguan harus Senin–Minggu.` };
          }
          if (metricKey === "SCHEDULE_MONTHLY" && (upperValue === null || !Number.isInteger(upperValue) || upperValue < 1 || upperValue > 31)) {
            return { error: `${prefix}: tanggal jadwal bulanan harus 1–31.` };
          }
          if (metricKey === "SCHEDULE_DAILY" && upperValue !== null) {
            return { error: `${prefix}: jadwal harian tidak memerlukan nilai pengulangan tambahan.` };
          }
        }
        conditions.push({ source, parameter: null, deviceId: null, metricKey, operator, value, upperValue, unit });
      } else {
        if (!FEEDER_METRICS.includes(metricKey as (typeof FEEDER_METRICS)[number]) || !deviceId) {
          return { error: `${prefix}: indikator telemetri perangkat tidak dikenal.` };
        }
        if (metricKey === "HOPPER_REMAINING_PERCENT" && (unit !== "%" || value < 0 || value > 100 || (upperValue !== null && (upperValue < 0 || upperValue > 100)))) {
          return { error: `${prefix}: persentase sisa pakan harus menggunakan satuan % dan rentang 0–100.` };
        }
        conditions.push({ source, parameter: null, deviceId, metricKey, operator, value, upperValue, unit });
      }
    }

    groups.push({
      label: typeof rawGroup.label === "string" ? rawGroup.label.slice(0, 100) : `Grup ${groupIndex + 1}`,
      groupOrder: groupIndex + 1,
      logicOperator: rawGroup.logicOperator === "OR" ? "OR" : "AND",
      conditions,
    });
  }

  return { groups, hasClockCondition, waterConditions };
}

function hasInventoryStockInRawGroups(raw: unknown): boolean {
  if (!Array.isArray(raw)) return false;
  return raw.some((group) => isObject(group) && Array.isArray(group.conditions) &&
    group.conditions.some((condition) => isObject(condition) &&
      typeof condition.metricKey === "string" && condition.metricKey.startsWith(INVENTORY_STOCK_PREFIX)));
}

function hasInventoryStockCondition(groups: ConditionGroupInput[]): boolean {
  return groups.some((group) => group.conditions.some((condition) => condition.metricKey.startsWith(INVENTORY_STOCK_PREFIX)));
}

function hasPondScopedCondition(groups: ConditionGroupInput[]): boolean {
  return groups.some((group) => group.conditions.some((condition) =>
    condition.source === "WATER_QUALITY" || Boolean(condition.deviceId)));
}

async function hydrateInventoryStockConditions(groups: ConditionGroupInput[]): Promise<string | null> {
  const conditions = groups.flatMap((group) => group.conditions)
    .filter((condition) => condition.metricKey.startsWith(INVENTORY_STOCK_PREFIX));
  if (!conditions.length) return null;

  const itemIds = [...new Set(conditions.map((condition) => condition.metricKey.slice(INVENTORY_STOCK_PREFIX.length)))];
  const items = await prisma.inventoryItem.findMany({
    where: { id: { in: itemIds }, isActive: true },
    select: { id: true, unit: true },
  });
  if (items.length !== itemIds.length) return "Salah satu barang pemicu stok tidak ditemukan atau tidak aktif.";

  const byId = new Map(items.map((item) => [item.id, item]));
  for (const condition of conditions) {
    const itemId = condition.metricKey.slice(INVENTORY_STOCK_PREFIX.length);
    const item = byId.get(itemId);
    if (!item) return "Barang pemicu stok tidak ditemukan atau tidak aktif.";
    // Ambang dan operator berasal dari form. API hanya mengisi satuan master barang.
    condition.unit = item.unit;
  }
  return null;
}

async function normalizeInventoryActions(raw: unknown): Promise<InventoryActionInput[]> {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error("INVALID_INVENTORY_ACTIONS");

  const result: InventoryActionInput[] = [];
  for (const action of raw) {
    if (!isObject(action)) throw new Error("INVALID_INVENTORY_ACTIONS");
    const direction = action.direction;
    const itemId = typeof action.itemId === "string" ? action.itemId.trim() : "";
    const quantity = Number(action.quantity);
    const decimalPart = String(action.quantity).split(".")[1] ?? "";
    if (!EXPENSE_DIRECTIONS.includes(direction as (typeof EXPENSE_DIRECTIONS)[number]) || !itemId || !isFiniteNumber(action.quantity) || quantity <= 0 || decimalPart.length > 3) {
      throw new Error("INVALID_INVENTORY_ACTIONS");
    }
    const item = await prisma.inventoryItem.findFirst({
      where: { id: itemId, isActive: true },
      select: { id: true },
    });
    if (!item) throw new Error("INVENTORY_ITEM_NOT_FOUND");
    result.push({ direction: direction as InventoryActionInput["direction"], itemId, quantity });
  }
  return result;
}

// ======================================================
// GET — DETAIL JADWAL & PENGINGAT
// ======================================================

export async function GET(
  _request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi([
    "ADMIN",
    "PENGELOLA",
  ]);

  if (!auth.ok) return auth.response;

  const { id } = await params;

  const data = await prisma.reminderRule.findUnique({
    where: {
      id,
    },

    include: {
      pond: {
        select: {
          id: true,
          name: true,
          description: true,
        },
      },

      assignedTo: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },

      triggerItem: {
        select: {
          id: true,
          name: true,
          unit: true,
          currentStock: true,
          minimumStock: true,
        },
      },

      feederDevice: {
        select: {
          id: true,
          name: true,
          deviceCode: true,
          isActive: true,
        },
      },

      conditionGroups: {
        include: {
          conditions: true,
        },

        orderBy: {
          groupOrder: "asc",
        },
      },

      inventoryActions: {
        include: {
          item: {
            select: {
              id: true,
              name: true,
              unit: true,
            },
          },
        },

        orderBy: {
          createdAt: "asc",
        },
      },

      _count: {
        select: {
          events: true,
        },
      },
    },
  });

  if (!data) {
    return apiError(
      "Aturan pengingat tidak ditemukan.",
      404
    );
  }

  return NextResponse.json({
    success: true,
    data,
  });
}

// ======================================================
// PUT — UPDATE SELURUH KONFIGURASI IF-3
// ======================================================

export async function PUT(
  request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const parsed: unknown = await request.json().catch(() => null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return apiError("Data perubahan pengingat tidak valid.");
  }

  const body = parsed as Record<string, unknown>;
  const existing = await prisma.reminderRule.findUnique({ where: { id } });

  if (!existing) return apiError("Aturan pengingat tidak ditemukan.", 404);
  if (existing.triggerType === "INVENTORY_LOW") {
    return apiError("Pemicu stok minimum tidak lagi dikelola sebagai pengingat terpisah. Tambahkan barang pada Konfigurasi Trigger pengingat umum.", 409);
  }

  // A legacy MAINTENANCE_SCHEDULE can be edited by the current IF-3 builder.
  // When the new builder submits DEVICE_METRIC + conditionGroups, route it
  // through the grouped-condition update path instead of silently ignoring
  // the new clock/day conditions in the legacy branch.
  const migrateLegacyScheduleToMetric =
    existing.triggerType === "MAINTENANCE_SCHEDULE" &&
    body.triggerType === "DEVICE_METRIC";

  if (existing.triggerType !== "DEVICE_METRIC" && !migrateLegacyScheduleToMetric) {
    const name = typeof body.name === "string" ? body.name.trim() : existing.name;
    const instruction = typeof body.instruction === "string" ? body.instruction.trim() : (existing.instruction ?? "");
    const actionMode = ACTION_MODES.includes(body.actionMode as (typeof ACTION_MODES)[number])
      ? body.actionMode as (typeof ACTION_MODES)[number]
      : existing.actionMode;
    const assignedToId = body.assignedToId !== undefined
      ? (typeof body.assignedToId === "string" && body.assignedToId.trim() ? body.assignedToId.trim() : null)
      : existing.assignedToId;
    const minimumValue = body.minimumValue !== undefined
      ? normalizeNumber(body.minimumValue)
      : existing.minimumValue === null ? null : Number(existing.minimumValue);
    const maximumValue = body.maximumValue !== undefined
      ? normalizeNumber(body.maximumValue)
      : existing.maximumValue === null ? null : Number(existing.maximumValue);
    const scheduledAt = body.scheduledAt !== undefined
      ? (typeof body.scheduledAt === "string" && body.scheduledAt.trim() ? new Date(body.scheduledAt) : null)
      : existing.scheduledAt;
    const repeatIntervalMinutes = body.repeatIntervalMinutes !== undefined
      ? (body.repeatIntervalMinutes === null || body.repeatIntervalMinutes === "" ? null : Number(body.repeatIntervalMinutes))
      : existing.repeatIntervalMinutes;
    const maintenanceTask = body.maintenanceTask !== undefined
      ? (typeof body.maintenanceTask === "string" && body.maintenanceTask.trim() ? body.maintenanceTask.trim() : null)
      : existing.maintenanceTask;
    const triggerItemId = body.triggerItemId !== undefined
      ? (typeof body.triggerItemId === "string" && body.triggerItemId.trim() ? body.triggerItemId.trim() : null)
      : existing.triggerItemId;

    if (!name || name.length > 150) return apiError("Nama pengingat wajib diisi dan maksimal 150 karakter.");
    if (existing.triggerType !== "INVENTORY_LOW" && !instruction) return apiError("Instruksi tindakan wajib diisi.");
    if (minimumValue !== null && !Number.isFinite(minimumValue)) return apiError("Batas minimum harus berupa angka yang valid.");
    if (maximumValue !== null && !Number.isFinite(maximumValue)) return apiError("Batas maksimum harus berupa angka yang valid.");
    if (minimumValue !== null && maximumValue !== null && minimumValue > maximumValue) return apiError("Batas minimum tidak boleh lebih besar dari batas maksimum.");
    if (existing.triggerType === "WATER_QUALITY" && minimumValue === null && maximumValue === null) return apiError("Minimal satu ambang batas kualitas air wajib diisi.");
    if (existing.triggerType === "MAINTENANCE_SCHEDULE" && (!scheduledAt || Number.isNaN(scheduledAt.getTime()))) return apiError("Tanggal dan waktu jadwal wajib valid.");
    if (repeatIntervalMinutes !== null && (!Number.isInteger(repeatIntervalMinutes) || repeatIntervalMinutes <= 0)) return apiError("Interval pengulangan harus berupa bilangan bulat positif dalam menit.");
    if (existing.triggerType === "INVENTORY_LOW" && actionMode !== "MANUAL") return apiError("Pemicu stok minimum hanya mengirim notifikasi kepada seluruh Pengelola.");

    if ((actionMode === "MANUAL" || actionMode === "BOTH") && existing.triggerType !== "INVENTORY_LOW") {
      if (!assignedToId) return apiError("Pengelola penanggung jawab wajib dipilih untuk tindakan manual.");
      const user = await prisma.user.findFirst({ where: { id: assignedToId, role: "PENGELOLA", isActive: true }, select: { id: true } });
      if (!user) return apiError("Pengelola penanggung jawab tidak ditemukan atau tidak aktif.", 404);
    }

    let feederDeviceId = actionMode === "MANUAL" ? null : (typeof body.feederDeviceId === "string" ? body.feederDeviceId : existing.feederDeviceId);
  
    if (actionMode === "AUTOMATIC" || actionMode === "BOTH") {
      if (!existing.pondId) return apiError("Aturan otomatis membutuhkan kolam sasaran.");
      if (!feederDeviceId) return apiError("Perangkat Auto-Feeder wajib dipilih.");
      const feeder = await prisma.device.findFirst({
        where: { id: feederDeviceId, pondId: existing.pondId, type: "FEEDER", isActive: true },
        select: { id: true, deviceCode: true },
      });
      if (!feeder) return apiError("Auto-Feeder tidak ditemukan, tidak aktif, atau bukan milik kolam aturan ini.", 404);
      try {
        const presence = await readDevicePresence(feeder.deviceCode);
        if (!isDevicePresenceOnline(presence)) return apiError("Auto-Feeder sedang offline. Periksa koneksi perangkat sebelum menyimpan perubahan.", 409);
      } catch (error) {
        console.error("LEGACY_REMINDER_EDIT_PRESENCE_ERROR", error);
        return apiError("Gagal memeriksa status Auto-Feeder dari Firebase.", 503);
      }
    }

    if (existing.triggerType === "INVENTORY_LOW") {
      if (!triggerItemId) return apiError("Barang pemicu stok minimum wajib dipilih.");
      const item = await prisma.inventoryItem.findFirst({ where: { id: triggerItemId, isActive: true }, select: { id: true } });
      if (!item) return apiError("Barang pemicu tidak ditemukan atau tidak aktif.", 404);
    }

    try {
      const updated = await prisma.$transaction(async (tx) => {
        if (existing.triggerType === "WATER_QUALITY" && existing.pondId) {
          const parameter = existing.parameter;
          if (parameter) {
            const minKey = parameter === "PH" ? "phMinimum" : parameter === "TEMPERATURE" ? "temperatureMinimum" : "tdsMinimum";
            const maxKey = parameter === "PH" ? "phMaximum" : parameter === "TEMPERATURE" ? "temperatureMaximum" : "tdsMaximum";
            const thresholdData: Record<string, number> = {};
            if (minimumValue !== null) thresholdData[minKey] = minimumValue;
            if (maximumValue !== null) thresholdData[maxKey] = maximumValue;
            if (Object.keys(thresholdData).length) await tx.pond.update({ where: { id: existing.pondId }, data: thresholdData as Prisma.PondUpdateInput });
          }
        }

        const data = await tx.reminderRule.update({
          where: { id },
          data: {
            name,
            instruction: instruction || null,
            actionMode,
            assignedToId: actionMode === "MANUAL" || actionMode === "BOTH" ? assignedToId : null,
            feederDeviceId,
            minimumValue: existing.triggerType === "WATER_QUALITY" ? minimumValue : existing.minimumValue,
            maximumValue: existing.triggerType === "WATER_QUALITY" ? maximumValue : existing.maximumValue,
            scheduledAt: existing.triggerType === "MAINTENANCE_SCHEDULE" ? scheduledAt : existing.scheduledAt,
            nextRunAt: existing.triggerType === "MAINTENANCE_SCHEDULE" && body.scheduledAt !== undefined ? scheduledAt : existing.nextRunAt,
            repeatIntervalMinutes: existing.triggerType === "MAINTENANCE_SCHEDULE" ? repeatIntervalMinutes : existing.repeatIntervalMinutes,
            maintenanceTask: existing.triggerType === "MAINTENANCE_SCHEDULE" ? maintenanceTask : existing.maintenanceTask,
            triggerItemId: existing.triggerType === "INVENTORY_LOW" ? triggerItemId : existing.triggerItemId,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: auth.context.user.id,
            action: "UPDATE_REMINDER_RULE",
            entityType: "REMINDER_RULE",
            entityId: id,
            beforeData: { name: existing.name, actionMode: existing.actionMode },
            afterData: { name, actionMode, assignedToId, scheduledAt, repeatIntervalMinutes },
          },
        });
        return data;
      });
      return NextResponse.json({ success: true, message: "Pengingat berhasil diperbarui.", data: updated });
    } catch (error) {
      console.error("UPDATE_LEGACY_REMINDER_RULE", error);
      return apiError("Gagal memperbarui pengingat.", 500);
    }
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const pondId = typeof body.pondId === "string" && body.pondId.trim() ? body.pondId.trim() : null;
  const instruction = typeof body.instruction === "string" ? body.instruction.trim() : "";
  const actionMode = ACTION_MODES.includes(body.actionMode as (typeof ACTION_MODES)[number])
    ? body.actionMode as (typeof ACTION_MODES)[number]
    : null;
  const assignedToId = typeof body.assignedToId === "string" && body.assignedToId ? body.assignedToId : null;
  const plannedIterationCount = Number(body.plannedIterationCount ?? 1);

  if (!name || name.length > 150) return apiError("Nama pengingat wajib diisi dan maksimal 150 karakter.");
  if (!instruction) return apiError("Catatan/instruksi prosedur standar wajib diisi.");
  if (!actionMode) return apiError("Mode tindakan tidak valid.");
  if (!Number.isInteger(plannedIterationCount) || plannedIterationCount < 1) {
    return apiError("Jumlah iterasi pelaksanaan minimal 1.");
  }

  const pond = pondId
    ? await prisma.pond.findFirst({ where: { id: pondId, isActive: true }, select: { id: true } })
    : null;
  if (pondId && !pond) return apiError("Kolam tidak ditemukan atau tidak aktif.", 404);

  const rawHasInventoryStockCondition = hasInventoryStockInRawGroups(body.conditionGroups);
  if (rawHasInventoryStockCondition && actionMode !== "MANUAL") {
    return apiError("Pemicu stok hanya dapat menggunakan pelaksana Pengelola Tambak.");
  }
  if (actionMode === "MANUAL" || actionMode === "BOTH") {
    if (!assignedToId) return apiError("Pengelola Tambak yang ditugaskan wajib dipilih.");
    const assignee = await prisma.user.findFirst({
      where: {
        id: assignedToId,
        role: "PENGELOLA",
        isActive: true,
      },
      select: { id: true },
    });
    if (!assignee) return apiError("Pelaksana harus merupakan akun pengguna aktif.", 404);
  }

  let feederDeviceId: string | null = null;

  if (actionMode === "AUTOMATIC" || actionMode === "BOTH") {
    if (!pondId) return apiError("Kolam sasaran wajib dipilih untuk tindakan Auto-Feeder.");
    feederDeviceId = typeof body.feederDeviceId === "string" ? body.feederDeviceId : null;
    if (!feederDeviceId) return apiError("Perangkat Auto-Feeder wajib dipilih.");

    const feeder = await prisma.device.findFirst({
      where: { id: feederDeviceId, pondId, type: "FEEDER", isActive: true },
      select: { id: true, deviceCode: true },
    });
    if (!feeder) return apiError("Auto-Feeder tidak ditemukan, tidak aktif, atau bukan milik kolam yang dipilih.", 404);

    try {
      const presence = await readDevicePresence(feeder.deviceCode);
      if (!isDevicePresenceOnline(presence)) {
        return apiError("Auto-Feeder sedang offline. Periksa koneksi perangkat sebelum menyimpan jadwal otomatis.", 409);
      }
    } catch (error) {
      console.error("REMINDER_EDIT_FEEDER_PRESENCE_ERROR", error);
      return apiError("Gagal memeriksa status Auto-Feeder dari Firebase Realtime Database.", 503);
    }
    // Fixed one-throw command; no user-entered quantity or inventory relation.
  }

  const validated = validateConditionGroups(body.conditionGroups);
  if ("error" in validated) return apiError(validated.error);
  const conditionGroups = validated.groups;
  const waterConditions = validated.waterConditions;
  const inventoryHydrationError = await hydrateInventoryStockConditions(conditionGroups);
  if (inventoryHydrationError) return apiError(inventoryHydrationError, 404);
  const hasInventoryCondition = hasInventoryStockCondition(conditionGroups);
  if (hasInventoryCondition && actionMode !== "MANUAL") {
    return apiError("Pemicu stok hanya dapat menggunakan pelaksana Pengelola Tambak.");
  }
  if (hasPondScopedCondition(conditionGroups) && !pondId) {
    return apiError("Kolam sasaran wajib dipilih untuk indikator sensor atau feeder.");
  }
  if ((actionMode === "AUTOMATIC" || actionMode === "BOTH") && !validated.hasClockCondition) {
    return apiError("Auto-Feeder harus memiliki indikator Jam sebagai jadwal pemicu.");
  }

  // Pilihan indikator mengikuti perangkat yang secara administratif masih
  // aktif pada kolam. Status online ditampilkan terpisah pada form.
  if (waterConditions.length) {
    const sensorIds = [...new Set(waterConditions.map((condition) => condition.deviceId).filter((id): id is string => Boolean(id)))];
    const activeSensors = await prisma.device.findMany({
      where: { id: { in: sensorIds }, pondId: pondId!, type: "SENSOR", isActive: true },
      select: { id: true },
    });
    if (sensorIds.length === 0 || activeSensors.length !== sensorIds.length) {
      return apiError("Setiap parameter kualitas air harus menggunakan sensor aktif yang terhubung ke kolam terpilih.", 409);
    }
  }

  const feederConditionDeviceIds = [...new Set(
    conditionGroups.flatMap((group) =>
      group.conditions
        .filter((condition) => condition.source === "DEVICE_TELEMETRY" && condition.deviceId)
        .map((condition) => condition.deviceId as string)
    )
  )];
  if (feederConditionDeviceIds.length) {
    const activeFeeders = await prisma.device.findMany({
      where: {
        id: { in: feederConditionDeviceIds },
        pondId: pondId!,
        type: "FEEDER",
        isActive: true,
      },
      select: { id: true },
    });
    if (activeFeeders.length !== feederConditionDeviceIds.length) {
      return apiError("Indikator feeder hanya boleh menggunakan perangkat feeder aktif pada kolam yang dipilih.", 409);
    }
  }

  let inventoryActions: InventoryActionInput[];
  try {
    inventoryActions = await normalizeInventoryActions(body.inventoryActions);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVENTORY_ITEM_NOT_FOUND") {
      return apiError("Salah satu barang pada template mutasi tidak ditemukan atau tidak aktif.", 404);
    }
    return apiError("Template pemasukan/pengeluaran barang tidak valid.");
  }
  if (actionMode !== "MANUAL" && inventoryActions.length > 0) {
    return apiError("Mutasi stok Auto-Feeder dihitung dari hasil lemparan yang berhasil dikonfirmasi, bukan dari template mutasi manual.");
  }

  const thresholdUpdates: Record<string, number> = {};
  for (const condition of waterConditions) {
    const parameter = condition.parameter!;
    if (condition.operator === "GT" || condition.operator === "GTE") {
      thresholdUpdates[parameter === "PH" ? "phMaximum" : parameter === "TEMPERATURE" ? "temperatureMaximum" : "tdsMaximum"] =
        condition.operator === "GTE" ? Number((condition.value - 0.01).toFixed(2)) : condition.value;
    }
    if (condition.operator === "LT" || condition.operator === "LTE") {
      thresholdUpdates[parameter === "PH" ? "phMinimum" : parameter === "TEMPERATURE" ? "temperatureMinimum" : "tdsMinimum"] =
        condition.operator === "LTE" ? Number((condition.value + 0.01).toFixed(2)) : condition.value;
    }
    if (condition.operator === "OUTSIDE_RANGE" && condition.upperValue != null) {
      const minKey = parameter === "PH" ? "phMinimum" : parameter === "TEMPERATURE" ? "temperatureMinimum" : "tdsMinimum";
      const maxKey = parameter === "PH" ? "phMaximum" : parameter === "TEMPERATURE" ? "temperatureMaximum" : "tdsMaximum";
      thresholdUpdates[minKey] = condition.value;
      thresholdUpdates[maxKey] = condition.upperValue;
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (Object.keys(thresholdUpdates).length && pondId) {
        await tx.pond.update({ where: { id: pondId }, data: thresholdUpdates as Prisma.PondUpdateInput });
      }

      // Ganti seluruh detail kondisi dan template mutasi secara atomik agar
      // hasil edit tidak menyisakan indikator dari konfigurasi sebelumnya.
      await tx.reminderConditionGroup.deleteMany({ where: { ruleId: id } });
      await tx.reminderRuleInventoryAction.deleteMany({ where: { ruleId: id } });

      const inventoryActionCreates: Array<{
        itemId: string;
        direction: "IN" | "OUT";
        quantity: number;
        unitSnapshot: string;
      }> = [];
      for (const action of inventoryActions) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: action.itemId, isActive: true },
          select: { unit: true },
        });
        if (!item) throw new Error("INVENTORY_ITEM_NOT_FOUND");
        inventoryActionCreates.push({
          itemId: action.itemId,
          direction: action.direction,
          quantity: action.quantity,
          unitSnapshot: item.unit,
        });
      }

      const data = await tx.reminderRule.update({
        where: { id },
        data: {
          // Convert a legacy schedule into the current grouped-condition model
          // when the new form explicitly submits DEVICE_METRIC.
          triggerType: migrateLegacyScheduleToMetric ? "DEVICE_METRIC" : existing.triggerType,
          name,
          pondId,
          actionMode,
          instruction,
          assignedToId: actionMode === "MANUAL" || actionMode === "BOTH" ? assignedToId : null,
          plannedIterationCount,
          feederDeviceId: actionMode === "MANUAL" ? null : feederDeviceId,
          // Clear legacy schedule fields after migration; the new scheduler
          // evaluates legacy clock indicators and recurring schedule conditions instead.
          scheduledAt: migrateLegacyScheduleToMetric ? null : existing.scheduledAt,
          nextRunAt: migrateLegacyScheduleToMetric ? null : existing.nextRunAt,
          repeatIntervalMinutes: migrateLegacyScheduleToMetric ? null : existing.repeatIntervalMinutes,
          maintenanceTask: migrateLegacyScheduleToMetric ? null : existing.maintenanceTask,
          parameter: migrateLegacyScheduleToMetric ? null : existing.parameter,
          minimumValue: migrateLegacyScheduleToMetric ? null : existing.minimumValue,
          maximumValue: migrateLegacyScheduleToMetric ? null : existing.maximumValue,
          triggerItemId: migrateLegacyScheduleToMetric ? null : existing.triggerItemId,
          logicBetweenGroups: body.logicBetweenGroups === "OR" ? "OR" : "AND",
          scheduleTimezone: TIME_ZONE,
          conditionGroups: {
            create: conditionGroups.map((group, groupIndex) => ({
              label: group.label || `Grup ${groupIndex + 1}`,
              groupOrder: groupIndex + 1,
              logicOperator: group.logicOperator === "OR" ? "OR" : "AND",
              conditions: {
                create: group.conditions.map((condition) => ({
                  source: condition.source,
                  parameter: condition.parameter ?? null,
                  deviceId: condition.deviceId ?? null,
                  metricKey: condition.metricKey,
                  operator: condition.operator,
                  value: condition.value,
                  upperValue: condition.upperValue ?? null,
                  unit: condition.unit ?? null,
                })),
              },
            })),
          },
          ...(inventoryActionCreates.length
            ? { inventoryActions: { create: inventoryActionCreates } }
            : {}),
        },
        include: {
          pond: { select: { id: true, name: true, description: true } },
          assignedTo: { select: { id: true, name: true, email: true } },
          feederDevice: { select: { id: true, name: true, deviceCode: true, isActive: true } },
          conditionGroups: { include: { conditions: true }, orderBy: { groupOrder: "asc" } },
          inventoryActions: { include: { item: { select: { id: true, name: true, unit: true } } }, orderBy: { createdAt: "asc" } },
          _count: { select: { events: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "UPDATE_REMINDER_RULE",
          entityType: "REMINDER_RULE",
          entityId: id,
          beforeData: { name: existing.name, pondId: existing.pondId, assignedToId: existing.assignedToId },
          afterData: { name, pondId, assignedToId, actionMode, conditionGroupCount: conditionGroups.length },
        },
      });

      return data;
    });

    // Jika kondisi terbaru sudah terpenuhi, buat event dan inbox notification
    // sekarang. EventKey menjaga agar pembacaan yang sama tidak diduplikasi.
    const pushJobs = await prisma.$transaction((tx) =>
      evaluateReminderRuleAgainstLatestReadings(tx, id)
    );
    let sent = 0;
    let failed = 0;
    for (const job of pushJobs) {
      try {
        const result = await sendPushToUsers(job.userIds, job.payload);
        sent += result.sent;
        failed += result.failed;
      } catch (error) {
        failed += job.userIds.length;
        console.error("REMINDER_EDIT_PUSH_ERROR", error);
      }
    }
    const feederDispatch = await dispatchPendingFeederExecutions().catch((error) => {
      console.error("REMINDER_EDIT_FEEDER_DISPATCH_ERROR", error);
      return { checked: 0, sent: 0, failed: 0, waiting: 0 };
    });

    return NextResponse.json({
      success: true,
      message: "Jadwal dan pengingat berhasil diperbarui.",
      data: updated,
      notifications: { jobs: pushJobs.length, sent, failed },
      feederDispatch,
    });
  } catch (error) {
    console.error("UPDATE_REMINDER_RULE", error);
    if (error instanceof Error && error.message === "INVENTORY_ITEM_NOT_FOUND") {
      return apiError("Salah satu barang pada template mutasi tidak ditemukan atau tidak aktif.", 404);
    }
    return apiError("Gagal memperbarui jadwal dan pengingat.", 500);
  }
}

// ======================================================
// PATCH — UPDATE JADWAL & PENGINGAT
// ======================================================

export async function PATCH(
  request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi([
    "ADMIN",
    "PENGELOLA",
  ]);

  if (!auth.ok) return auth.response;

  const { id } = await params;

  const body = await request.json().catch(() => null);

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return apiError("Data perubahan tidak valid.");
  }

  try {
    // ==================================================
    // CHECK EXISTING REMINDER
    // ==================================================

    const existing = await prisma.reminderRule.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      return apiError(
        "Aturan pengingat tidak ditemukan.",
        404
      );
    }

    // ==================================================
    // VALIDATE NAME
    // ==================================================

    if (
      body.name !== undefined &&
      (
        typeof body.name !== "string" ||
        !body.name.trim()
      )
    ) {
      return apiError(
        "Nama pengingat tidak boleh kosong."
      );
    }

    // ==================================================
    // VALIDATE ACTIVE STATUS
    // ==================================================

    if (
      body.isActive !== undefined &&
      typeof body.isActive !== "boolean"
    ) {
      return apiError(
        "Status pengingat tidak valid."
      );
    }

    // ==================================================
    // VALIDATE ACTION MODE
    // ==================================================

    if (
      body.actionMode !== undefined &&
      !ACTION_MODES.includes(body.actionMode as (typeof ACTION_MODES)[number])
    ) {
      return apiError(
        "Mode tindakan tidak valid."
      );
    }

    const nextActionMode =
      body.actionMode ?? existing.actionMode;

    if (
      (nextActionMode === "MANUAL" || nextActionMode === "BOTH") &&
      !existing.assignedToId
    ) {
      return apiError("Mode manual membutuhkan Pengelola penanggung jawab. Edit aturan untuk memilih pelaksana.");
    }

    if (
      nextActionMode !== "MANUAL" &&
      !existing.feederDeviceId
    ) {
      return apiError(
        "Konfigurasi automatic feeder belum lengkap."
      );
    }

    // ==================================================
    // VALIDATE INSTRUCTION
    // ==================================================

    if (
      body.instruction !== undefined &&
      body.instruction !== null &&
      typeof body.instruction !== "string"
    ) {
      return apiError(
        "Instruksi tindakan tidak valid."
      );
    }

    // ==================================================
    // VALIDATE THRESHOLD VALUES
    // ==================================================

    for (const field of [
      "minimumValue",
      "maximumValue",
    ] as const) {
      const value = body[field];

      if (
        value !== undefined &&
        value !== null &&
        value !== "" &&
        !isFiniteNumber(value)
      ) {
        return apiError(
          "Nilai ambang batas harus berupa angka yang valid."
        );
      }
    }

    const minimumValue =
      body.minimumValue !== undefined
        ? normalizeNumber(body.minimumValue)
        : existing.minimumValue === null
          ? null
          : Number(existing.minimumValue);

    const maximumValue =
      body.maximumValue !== undefined
        ? normalizeNumber(body.maximumValue)
        : existing.maximumValue === null
          ? null
          : Number(existing.maximumValue);

    if (existing.triggerType === "WATER_QUALITY") {
      if (
        minimumValue === null &&
        maximumValue === null
      ) {
        return apiError(
          "Minimal satu ambang batas kualitas air wajib diisi."
        );
      }
    }

    if (
      minimumValue !== null &&
      maximumValue !== null &&
      minimumValue > maximumValue
    ) {
      return apiError(
        "Batas minimum tidak boleh lebih besar dari batas maksimum."
      );
    }

    // ==================================================
    // VALIDATE SCHEDULE
    // ==================================================

    let scheduledAt: Date | null | undefined;

    if (body.scheduledAt !== undefined) {
      if (
        body.scheduledAt !== null &&
        body.scheduledAt !== "" &&
        typeof body.scheduledAt !== "string"
      ) {
        return apiError("Format jadwal tidak valid.");
      }

      scheduledAt = body.scheduledAt
        ? new Date(body.scheduledAt)
        : null;

      if (
        scheduledAt &&
        Number.isNaN(scheduledAt.getTime())
      ) {
        return apiError(
          "Tanggal jadwal tidak valid."
        );
      }
    }

    if (
      existing.triggerType === "MAINTENANCE_SCHEDULE" &&
      scheduledAt === null
    ) {
      return apiError(
        "Jadwal pemeliharaan tidak boleh dikosongkan."
      );
    }

    // ==================================================
    // UPDATE DATABASE
    // ==================================================

    const data = await prisma.reminderRule.update({
      where: {
        id,
      },

      data: {
        ...(body.name !== undefined
          ? {
              name: body.name.trim(),
            }
          : {}),

        ...(body.isActive !== undefined
          ? {
              isActive: body.isActive,
            }
          : {}),

        ...(body.instruction !== undefined
          ? {
              instruction:
                body.instruction?.trim() || null,
            }
          : {}),

        ...(body.actionMode !== undefined
          ? {
              actionMode: body.actionMode,
              assignedToId: body.actionMode === "AUTOMATIC" ? null : existing.assignedToId,
            }
          : {}),

        ...(body.minimumValue !== undefined
          ? {
              minimumValue,
            }
          : {}),

        ...(body.maximumValue !== undefined
          ? {
              maximumValue,
            }
          : {}),

        ...(scheduledAt !== undefined
          ? {
              scheduledAt,
              nextRunAt: scheduledAt,
            }
          : {}),
      },

      include: {
        pond: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },

        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        triggerItem: {
          select: {
            id: true,
            name: true,
            unit: true,
            currentStock: true,
            minimumStock: true,
          },
        },

        feederDevice: {
          select: {
            id: true,
            name: true,
            deviceCode: true,
            isActive: true,
          },
        },

        conditionGroups: {
          include: {
            conditions: true,
          },

          orderBy: {
            groupOrder: "asc",
          },
        },

        inventoryActions: {
          include: {
            item: {
              select: {
                id: true,
                name: true,
                unit: true,
              },
            },
          },
        },

        _count: {
          select: {
            events: true,
          },
        },
      },
    });

    // ==================================================
    // SUCCESS RESPONSE
    // ==================================================

    const message =
      body.isActive !== undefined
        ? body.isActive
          ? "Pengingat berhasil diaktifkan."
          : "Pengingat berhasil dinonaktifkan."
        : "Jadwal & pengingat berhasil diperbarui.";

    // Saat aturan DEVICE_METRIC aktif (termasuk saat diaktifkan kembali),
    // evaluasi langsung pembacaan terakhir yang sudah tersimpan.
    let evaluationError = false;
    const pushJobs =
      data.isActive && data.triggerType === "DEVICE_METRIC"
        ? await prisma
            .$transaction((tx) =>
              evaluateReminderRuleAgainstLatestReadings(tx, data.id)
            )
            .catch((error) => {
              evaluationError = true;
              console.error("[REMINDER_UPDATE_EVALUATION_ERROR]", error);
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
        console.error("[REMINDER_UPDATE_PUSH_ERROR]", error);
      }
    }
    const feederDispatch = await dispatchPendingFeederExecutions().catch((error) => {
      console.error("[REMINDER_UPDATE_FEEDER_DISPATCH_ERROR]", error);
      return { checked: 0, sent: 0, failed: 0, waiting: 0 };
    });

    return NextResponse.json({
      success: true,
      message,
      data,
      evaluation: {
        attempted: data.isActive && data.triggerType === "DEVICE_METRIC",
        error: evaluationError,
      },
      notifications: {
        jobs: pushJobs.length,
        sent: pushSent,
        failed: pushFailed,
      },
      feederDispatch,
    });
  } catch (error) {
    console.error(
      "[REMINDER_PATCH_ERROR]",
      error
    );

    return apiError(
      "Gagal memperbarui jadwal & pengingat.",
      500
    );
  }
}

// ======================================================
// DELETE — HAPUS JADWAL & PENGINGAT
// ======================================================


export async function DELETE(
  _request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.reminderRule.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          _count: {
            select: { events: true },
          },
        },
      });

      if (!existing) {
        return { status: "NOT_FOUND" as const };
      }

      // Hapus seluruh kejadian/notifikasi milik pengingat.
      // Aktivitas operasional dan eksekusi feeder
      // harus tetap dipertahankan melalui relasi SetNull.
      const deletedEvents = await tx.reminderEvent.deleteMany({
        where: { ruleId: id },
      });

      // Hapus aturan pengingat secara permanen.
      await tx.reminderRule.delete({
        where: { id },
      });

      // Simpan audit log.
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "DELETE_REMINDER_RULE",
          entityType: "REMINDER_RULE",
          entityId: id,
          beforeData: {
            name: existing.name,
            eventCount: existing._count.events,
          },
          afterData: {
            deleted: true,
            deletedEventCount: deletedEvents.count,
          },
        },
      });

      return {
        status: "DELETED" as const,
        name: existing.name,
        deletedEventCount: deletedEvents.count,
      };
    });

    if (result.status === "NOT_FOUND") {
      return apiError("Aturan pengingat tidak ditemukan.", 404);
    }

    return NextResponse.json({
      success: true,
      message: `Pengingat "${result.name}" berhasil dihapus permanen.`,
      data: {
        deleted: true,
        deletedEventCount: result.deletedEventCount,
      },
    });

  } catch (error) {
    console.error("[REMINDER_DELETE_ERROR]", error);

    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error
        ? error.code
        : null;

    if (code === "P2003" || code === "P2014") {
      return apiError(
        "Pengingat masih memiliki relasi data yang membatasi penghapusan.",
        409
      );
    }

    if (code === "P2034") {
      return apiError(
        "Terjadi perubahan data secara bersamaan. Silakan coba kembali.",
        409
      );
    }

    return apiError(
      "Gagal menghapus pengingat secara permanen.",
      500
    );
  }
}

