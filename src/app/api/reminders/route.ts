import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import {
  evaluateReminderRuleAgainstLatestReadings,
  type ReminderPushJob,
} from "@/lib/reminder-condition-evaluator";
import { sendPushToUsers } from "@/lib/web-push";
import { isDevicePresenceOnline, readDevicePresence } from "@/lib/iot/firebase-admin";
import { dispatchPendingFeederExecutions } from "@/lib/iot/feeder-executions";
import type { Prisma } from "@/generated/prisma/client";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WATER_PARAMETERS = ["PH", "TEMPERATURE", "TDS"] as const;
const OPERATORS = ["LT", "LTE", "GT", "GTE", "EQ", "NEQ", "BETWEEN", "OUTSIDE_RANGE"] as const;
const EXPENSE_DIRECTIONS = ["IN", "OUT"] as const;
const WEEKLY_MINUTES = 7 * 24 * 60;
const TIME_ZONE = "Asia/Jakarta";
const VIRTUAL_METRICS = ["TIME_OF_DAY", "DAY_OF_WEEK", "SCHEDULE_INTERVAL_DAYS", "SCHEDULE_WEEKLY", "SCHEDULE_DAILY", "SCHEDULE_MONTHLY"] as const;
const FEEDER_METRICS = ["HOPPER_REMAINING_PERCENT"] as const;
const INVENTORY_STOCK_PREFIX = "INVENTORY_STOCK:";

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
type InventoryActionInput = { direction: (typeof EXPENSE_DIRECTIONS)[number]; itemId: string; quantity: number };
type ScheduleSlot = { dayOfWeek: number; time: string };

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isFiniteNumber(value: unknown): boolean {
  return (typeof value === "number" || typeof value === "string") && String(value).trim() !== "" && Number.isFinite(Number(value));
}
function getJakartaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: Number(value.year), month: Number(value.month), day: Number(value.day) };
}
function nextWeeklyOccurrence(dayOfWeek: number, time: string, now = new Date()): Date {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) throw new Error("INVALID_SCHEDULE_TIME");
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59 || dayOfWeek < 0 || dayOfWeek > 6) throw new Error("INVALID_SCHEDULE_TIME");
  const { year, month, day } = getJakartaDateParts(now);
  const currentDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  let offset = (dayOfWeek - currentDay + 7) % 7;
  let candidate = new Date(Date.UTC(year, month - 1, day + offset, hour - 7, minute));
  if (candidate.getTime() <= now.getTime()) {
    offset += 7;
    candidate = new Date(Date.UTC(year, month - 1, day + offset, hour - 7, minute));
  }
  return candidate;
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
    if (!EXPENSE_DIRECTIONS.includes(direction as (typeof EXPENSE_DIRECTIONS)[number]) || !itemId || !isFiniteNumber(action.quantity) || quantity <= 0 || decimalPart.length > 3) throw new Error("INVALID_INVENTORY_ACTIONS");
    const item = await prisma.inventoryItem.findFirst({ where: { id: itemId, isActive: true }, select: { id: true } });
    if (!item) throw new Error("INVENTORY_ITEM_NOT_FOUND");
    result.push({ direction: direction as InventoryActionInput["direction"], itemId, quantity });
  }
  return result;
}
function validateConditionGroups(raw: unknown): { groups: ConditionGroupInput[]; hasClockCondition: boolean; waterConditions: ConditionInput[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 10) return { error: "Minimal satu grup dan maksimal 10 grup kondisi harus dikonfigurasi." };
  const groups: ConditionGroupInput[] = [];
  const waterConditions: ConditionInput[] = [];
  const seenWater = new Set<string>();
  let hasClockCondition = false;
  for (const [groupIndex, rawGroup] of raw.entries()) {
    if (!isObject(rawGroup) || !Array.isArray(rawGroup.conditions) || rawGroup.conditions.length === 0 || rawGroup.conditions.length > 20) return { error: `Grup ${groupIndex + 1} harus memiliki 1 sampai 20 indikator.` };
    const conditions: ConditionInput[] = [];
    for (const [conditionIndex, rawCondition] of rawGroup.conditions.entries()) {
      const prefix = `Indikator ${conditionIndex + 1} pada grup ${groupIndex + 1}`;
      if (!isObject(rawCondition) || !["WATER_QUALITY", "DEVICE_TELEMETRY"].includes(String(rawCondition.source))) return { error: `${prefix}: sumber indikator tidak valid.` };
      if (!OPERATORS.includes(rawCondition.operator as Operator) || !isFiniteNumber(rawCondition.value)) return { error: `${prefix}: operator atau nilai tidak valid.` };
      const operator = rawCondition.operator as Operator;
      const value = Number(rawCondition.value);
      const upperValue = rawCondition.upperValue == null ? null : Number(rawCondition.upperValue);
      if (["BETWEEN", "OUTSIDE_RANGE"].includes(operator) && (!isFiniteNumber(rawCondition.upperValue) || !Number.isFinite(upperValue) || upperValue === null || value >= upperValue)) return { error: `${prefix}: nilai batas kedua harus valid dan lebih besar dari nilai pertama.` };
      const source = rawCondition.source as ConditionInput["source"];
      const metricKey = typeof rawCondition.metricKey === "string" ? rawCondition.metricKey.trim() : "";
      const parameter = rawCondition.parameter as WaterParameter | null | undefined;
      const deviceId = typeof rawCondition.deviceId === "string" && rawCondition.deviceId ? rawCondition.deviceId : null;
      const unit = typeof rawCondition.unit === "string" ? rawCondition.unit : null;
      if (source === "WATER_QUALITY") {
        if (!WATER_PARAMETERS.includes(parameter as WaterParameter) || metricKey !== parameter) return { error: `${prefix}: indikator kualitas air hanya pH, suhu, atau TDS.` };
        if (!deviceId) return { error: `${prefix}: pilih perangkat sensor untuk parameter kualitas air.` };
        const valueDecimals = String(rawCondition.value).split(".")[1]?.length ?? 0;
        const upperDecimals = rawCondition.upperValue == null ? 0 : String(rawCondition.upperValue).split(".")[1]?.length ?? 0;
        if (valueDecimals > 2 || upperDecimals > 2) return { error: `${prefix}: ambang batas sensor maksimal dua angka di belakang koma agar sama dengan konfigurasi FR-7.` };
        if (seenWater.has(parameter as string)) return { error: `${prefix}: parameter kualitas air yang sama hanya boleh dipakai sekali dalam satu aturan.` };
        seenWater.add(parameter as string);
        const condition = { source, parameter: parameter as WaterParameter, deviceId, metricKey, operator, value, upperValue, unit };
        conditions.push(condition);
        waterConditions.push(condition);
      } else {
        if (source !== "DEVICE_TELEMETRY") return { error: `${prefix}: sumber indikator tidak valid.` };
        if (metricKey.startsWith(INVENTORY_STOCK_PREFIX)) {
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
          if (metricKey === "TIME_OF_DAY" && (!Number.isInteger(value) || value < 0 || value > 1439 || (upperValue !== null && (!Number.isInteger(upperValue) || upperValue > 1439)))) return { error: `${prefix}: nilai jam harus berada pada rentang 00:00–23:59.` };
          if (metricKey === "DAY_OF_WEEK" && (!Number.isInteger(value) || value < 1 || value > 7 || !["EQ", "NEQ"].includes(operator))) return { error: `${prefix}: hari menggunakan pilihan Senin–Minggu dan operator = atau ≠.` };
          if (metricKey.startsWith("SCHEDULE_")) {
            if (operator !== "EQ" || !Number.isInteger(value) || value < 0 || value > 1439) return { error: `${prefix}: jadwal harus menggunakan operator = dan jam 00:00–23:59.` };
            if (metricKey === "SCHEDULE_INTERVAL_DAYS" && (upperValue === null || !Number.isInteger(upperValue) || upperValue < 1 || upperValue > 365)) return { error: `${prefix}: interval jadwal harus berupa bilangan bulat 1–365 hari.` };
            if (metricKey === "SCHEDULE_WEEKLY" && (upperValue === null || !Number.isInteger(upperValue) || upperValue < 1 || upperValue > 7)) return { error: `${prefix}: hari jadwal mingguan harus Senin–Minggu.` };
            if (metricKey === "SCHEDULE_MONTHLY" && (upperValue === null || !Number.isInteger(upperValue) || upperValue < 1 || upperValue > 31)) return { error: `${prefix}: tanggal jadwal bulanan harus 1–31.` };
            if (metricKey === "SCHEDULE_DAILY" && upperValue !== null) return { error: `${prefix}: jadwal harian tidak memerlukan nilai pengulangan tambahan.` };
          }
          conditions.push({ source, parameter: null, deviceId: null, metricKey, operator, value, upperValue, unit });
        } else {
          if (!FEEDER_METRICS.includes(metricKey as (typeof FEEDER_METRICS)[number]) || !deviceId) return { error: `${prefix}: indikator telemetri perangkat tidak dikenal.` };
          if (metricKey === "HOPPER_REMAINING_PERCENT" && (unit !== "%" || value < 0 || value > 100 || (upperValue !== null && (upperValue < 0 || upperValue > 100)))) return { error: `${prefix}: persentase sisa pakan harus menggunakan satuan % dan rentang 0–100.` };
          conditions.push({ source, parameter: null, deviceId, metricKey, operator, value, upperValue, unit });
        }
      }
    }
    groups.push({ label: typeof rawGroup.label === "string" ? rawGroup.label.slice(0, 100) : `Grup ${groupIndex + 1}`, groupOrder: groupIndex + 1, logicOperator: rawGroup.logicOperator === "OR" ? "OR" : "AND", conditions });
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

export async function GET() {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const data = await prisma.reminderRule.findMany({
    // Internal category rule used to persist device-offline inbox events.
    // It is not a user-configurable maintenance reminder.
    where: {
      triggerType: { not: "INVENTORY_LOW" },
      NOT: {
        name: "Perangkat IoT terputus",
        triggerType: "DEVICE_METRIC",
        pondId: null,
        createdById: null,
      },
    },
    include: {
      pond: { select: { id: true, name: true, description: true } },
      triggerItem: { select: { id: true, name: true, currentStock: true, minimumStock: true, unit: true } },
      feederDevice: { select: { id: true, name: true, deviceCode: true, isActive: true, isOnline: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      conditionGroups: { include: { conditions: true }, orderBy: { groupOrder: "asc" } },
      inventoryActions: { include: { item: { select: { id: true, name: true, unit: true } } }, orderBy: { createdAt: "asc" } },
      _count: { select: { events: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  try {
    const realtimeData = await Promise.all(
      data.map(async (rule) => {
        if (!rule.feederDevice) return rule;
        const presence = await readDevicePresence(rule.feederDevice.deviceCode);
        return {
          ...rule,
          feederDevice: {
            ...rule.feederDevice,
            isOnline: rule.feederDevice.isActive && isDevicePresenceOnline(presence),
          },
        };
      })
    );
    return NextResponse.json(
      { success: true, data: realtimeData },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("REMINDER_LIST_DEVICE_PRESENCE_ERROR", error);
    return apiError("Gagal membaca status Auto-Feeder dari Firebase Realtime Database.", 503);
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const parsed: unknown = await request.json().catch(() => null);
  if (!isObject(parsed)) return apiError("Data pengingat tidak valid.");
  const body = parsed;

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const triggerType = body.triggerType;
  const pondId = typeof body.pondId === "string" && body.pondId.trim() ? body.pondId.trim() : null;
  const instruction = typeof body.instruction === "string" ? body.instruction.trim() : "";
  const assignedToId = typeof body.assignedToId === "string" && body.assignedToId.trim() ? body.assignedToId.trim() : null;
  const actionMode = ["MANUAL", "AUTOMATIC", "BOTH"].includes(String(body.actionMode))
    ? body.actionMode as "MANUAL" | "AUTOMATIC" | "BOTH"
    : "MANUAL";

  if (!name || name.length > 150) return apiError("Nama pengingat wajib diisi dan maksimal 150 karakter.");
  if (!["DEVICE_METRIC", "MAINTENANCE_SCHEDULE", "WATER_QUALITY"].includes(String(triggerType))) {
    return apiError("Jenis pemicu pengingat tidak valid. Indikator Stok sekarang ditambahkan melalui Konfigurasi Trigger.");
  }
  if (!instruction) return apiError("Instruksi tindakan wajib diisi.");
  if (triggerType !== "DEVICE_METRIC" && !pondId) return apiError("Kolam sasaran wajib dipilih.");

  if (pondId) {
    const pond = await prisma.pond.findFirst({ where: { id: pondId, isActive: true }, select: { id: true } });
    if (!pond) return apiError("Kolam tidak ditemukan atau tidak aktif.", 404);
  }

  const rawHasInventoryStockCondition = triggerType === "DEVICE_METRIC" && hasInventoryStockInRawGroups(body.conditionGroups);

  if (actionMode === "MANUAL" || actionMode === "BOTH") {
    if (!assignedToId) return apiError("Pengelola Tambak yang ditugaskan wajib dipilih untuk tindakan manual.");
    const assignee = await prisma.user.findFirst({
      where: { id: assignedToId, role: "PENGELOLA", isActive: true },
      select: { id: true },
    });
    if (!assignee) return apiError("Pelaksana harus merupakan akun pengguna aktif.", 404);
  }

  let feederDeviceId: string | null = null;
  if (actionMode === "AUTOMATIC" || actionMode === "BOTH") {
    if (rawHasInventoryStockCondition) return apiError("Pemicu stok hanya dapat menggunakan pelaksana Pengelola Tambak.");
    if (!pondId) return apiError("Kolam sasaran wajib dipilih untuk tindakan Auto-Feeder.");
    feederDeviceId = typeof body.feederDeviceId === "string" ? body.feederDeviceId : null;
    if (!feederDeviceId) return apiError("Perangkat Auto-Feeder wajib dipilih.");
    const feeder = await prisma.device.findFirst({
      where: { id: feederDeviceId, pondId: pondId ?? undefined, type: "FEEDER", isActive: true },
      select: { id: true, deviceCode: true },
    });
    if (!feeder) return apiError("Auto-Feeder tidak ditemukan, tidak aktif, atau bukan milik kolam yang dipilih.", 404);
    let feederPresence;
    try {
      feederPresence = await readDevicePresence(feeder.deviceCode);
    } catch (error) {
      console.error("REMINDER_FEEDER_PRESENCE_ERROR", error);
      return apiError("Gagal memeriksa status Auto-Feeder dari Firebase Realtime Database.", 503);
    }
    if (!isDevicePresenceOnline(feederPresence)) {
      return apiError("Auto-Feeder sedang offline. Periksa koneksi perangkat sebelum menyimpan jadwal otomatis.", 409);
    }
    // Every reminder issues one motor-throw command. This is an internal
    // protocol value, not a user-configurable quantity.
  }

  let inventoryActions: InventoryActionInput[];
  try {
    inventoryActions = await normalizeInventoryActions(body.inventoryActions);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVENTORY_ITEM_NOT_FOUND") return apiError("Salah satu barang pada template mutasi tidak ditemukan atau tidak aktif.", 404);
    return apiError("Template pemasukan/pengeluaran barang tidak valid.");
  }
  if (actionMode !== "MANUAL" && inventoryActions.length > 0) {
    return apiError("Mutasi stok Auto-Feeder dicatat dari hasil lemparan yang dikonfirmasi perangkat, bukan dari template mutasi manual.");
  }

  const plannedIterationCount = Number(body.plannedIterationCount ?? 1);
  if (!Number.isInteger(plannedIterationCount) || plannedIterationCount < 1) return apiError("Jumlah iterasi pelaksanaan minimal 1.");

  let conditionGroups: ConditionGroupInput[] = [];
  let hasClockCondition = false;
  let waterConditions: ConditionInput[] = [];
  let scheduleEntries: Array<{ scheduledAt: Date; slot: ScheduleSlot | null }> = [];
  let legacyParameter: WaterParameter | null = null;
  let legacyMinimum: number | null = null;
  let legacyMaximum: number | null = null;

  if (triggerType === "DEVICE_METRIC") {
    if (!Array.isArray(body.conditionGroups)) return apiError("Konfigurasi grup indikator wajib diisi.");
    const validated = validateConditionGroups(body.conditionGroups);
    if ("error" in validated) return apiError(validated.error);
    conditionGroups = validated.groups;
    hasClockCondition = validated.hasClockCondition;
    waterConditions = validated.waterConditions;

    const inventoryHydrationError = await hydrateInventoryStockConditions(conditionGroups);
    if (inventoryHydrationError) return apiError(inventoryHydrationError, 404);
    const hasInventoryCondition = hasInventoryStockCondition(conditionGroups);
    if (hasInventoryCondition && actionMode !== "MANUAL") {
      return apiError("Pemicu stok hanya dapat menggunakan pelaksana Pengelola Tambak.");
    }
    if (hasPondScopedCondition(conditionGroups) && !pondId) {
      return apiError("Kolam sasaran wajib dipilih untuk indikator sensor atau feeder.");
    }

    if ((actionMode === "AUTOMATIC" || actionMode === "BOTH") && !hasClockCondition) {
      return apiError("Auto-Feeder harus memiliki indikator Jam dan/atau Hari sebagai jadwal pemicu.");
    }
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
    const feederConditionDeviceIds = [...new Set(conditionGroups.flatMap((group) => group.conditions
      .filter((condition) => condition.source === "DEVICE_TELEMETRY" && condition.deviceId)
      .map((condition) => condition.deviceId as string)))];
    if (feederConditionDeviceIds.length) {
      const activeFeeders = await prisma.device.findMany({
        where: { id: { in: feederConditionDeviceIds }, pondId: pondId!, type: "FEEDER", isActive: true },
        select: { id: true },
      });
      if (activeFeeders.length !== feederConditionDeviceIds.length) {
        return apiError("Indikator feeder hanya boleh menggunakan perangkat feeder aktif pada kolam yang dipilih.", 409);
      }
    }
  } else if (triggerType === "MAINTENANCE_SCHEDULE") {
    if (Array.isArray(body.scheduleSlots) && body.scheduleSlots.length > 0) {
      if (body.scheduleSlots.length > 21) return apiError("Maksimal 21 kombinasi hari dan jam jadwal.");
      for (const slot of body.scheduleSlots) {
        if (!isObject(slot) || !isFiniteNumber(slot.dayOfWeek) || !Number.isInteger(Number(slot.dayOfWeek)) || Number(slot.dayOfWeek) < 0 || Number(slot.dayOfWeek) > 6 || typeof slot.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time)) {
          return apiError("Kombinasi hari dan jam jadwal tidak valid.");
        }
      }
      const keys = body.scheduleSlots.map((slot) => `${Number((slot as JsonObject).dayOfWeek)}:${String((slot as JsonObject).time)}`);
      if (new Set(keys).size !== keys.length) return apiError("Kombinasi hari dan jam tidak boleh duplikat.");
      scheduleEntries = (body.scheduleSlots as JsonObject[]).map((slot) => ({
        slot: { dayOfWeek: Number(slot.dayOfWeek), time: String(slot.time) },
        scheduledAt: nextWeeklyOccurrence(Number(slot.dayOfWeek), String(slot.time)),
      }));
    } else {
      if (typeof body.scheduledAt !== "string" || !body.scheduledAt.trim()) return apiError("Tanggal dan waktu jadwal wajib diisi.");
      const scheduledAt = new Date(body.scheduledAt);
      if (Number.isNaN(scheduledAt.getTime())) return apiError("Tanggal dan waktu jadwal tidak valid.");
      const repeatIntervalMinutes = body.repeatIntervalMinutes == null || body.repeatIntervalMinutes === ""
        ? null
        : Number(body.repeatIntervalMinutes);
      if (repeatIntervalMinutes !== null && (!Number.isInteger(repeatIntervalMinutes) || repeatIntervalMinutes <= 0)) {
        return apiError("Interval pengulangan harus berupa bilangan bulat positif dalam menit.");
      }
      scheduleEntries = [{ slot: null, scheduledAt }];
    }
  } else if (triggerType === "WATER_QUALITY") {
    const parameter = body.parameter as WaterParameter;
    if (!WATER_PARAMETERS.includes(parameter)) return apiError("Parameter kualitas air tidak valid.");
    legacyParameter = parameter;
    legacyMinimum = body.minimumValue == null || body.minimumValue === "" ? null : Number(body.minimumValue);
    legacyMaximum = body.maximumValue == null || body.maximumValue === "" ? null : Number(body.maximumValue);
    if ((legacyMinimum === null && legacyMaximum === null) || (legacyMinimum !== null && !Number.isFinite(legacyMinimum)) || (legacyMaximum !== null && !Number.isFinite(legacyMaximum))) {
      return apiError("Minimal satu ambang batas kualitas air harus berupa angka yang valid.");
    }
    if (legacyMinimum !== null && legacyMaximum !== null && legacyMinimum > legacyMaximum) {
      return apiError("Batas minimum tidak boleh lebih besar dari batas maksimum.");
    }
    const activeSensor = await prisma.device.findFirst({ where: { pondId: pondId!, type: "SENSOR", isActive: true }, select: { id: true } });
    if (!activeSensor) return apiError("Pengingat kualitas air memerlukan sensor aktif pada kolam yang dipilih.", 409);
  }

  const repeatIntervalMinutes = triggerType === "MAINTENANCE_SCHEDULE"
    ? body.repeatIntervalMinutes == null || body.repeatIntervalMinutes === ""
      ? (scheduleEntries[0]?.slot ? WEEKLY_MINUTES : null)
      : Number(body.repeatIntervalMinutes)
    : null;

  try {
    const created = await prisma.$transaction(async (tx) => {
      const thresholdUpdates: Record<string, number> = {};
      for (const condition of waterConditions) {
        const parameter = condition.parameter!;
        if (condition.operator === "GT" || condition.operator === "GTE") thresholdUpdates[parameter === "PH" ? "phMaximum" : parameter === "TEMPERATURE" ? "temperatureMaximum" : "tdsMaximum"] = condition.value;
        if (condition.operator === "LT" || condition.operator === "LTE") thresholdUpdates[parameter === "PH" ? "phMinimum" : parameter === "TEMPERATURE" ? "temperatureMinimum" : "tdsMinimum"] = condition.value;
        if (condition.operator === "OUTSIDE_RANGE" && condition.upperValue != null) {
          const minKey = parameter === "PH" ? "phMinimum" : parameter === "TEMPERATURE" ? "temperatureMinimum" : "tdsMinimum";
          const maxKey = parameter === "PH" ? "phMaximum" : parameter === "TEMPERATURE" ? "temperatureMaximum" : "tdsMaximum";
          thresholdUpdates[minKey] = condition.value;
          thresholdUpdates[maxKey] = condition.upperValue;
        }
      }
      if (triggerType === "WATER_QUALITY") {
        if (legacyMinimum !== null) thresholdUpdates[legacyParameter === "PH" ? "phMinimum" : legacyParameter === "TEMPERATURE" ? "temperatureMinimum" : "tdsMinimum"] = legacyMinimum;
        if (legacyMaximum !== null) thresholdUpdates[legacyParameter === "PH" ? "phMaximum" : legacyParameter === "TEMPERATURE" ? "temperatureMaximum" : "tdsMaximum"] = legacyMaximum;
      }
      if (Object.keys(thresholdUpdates).length && pondId) {
        await tx.pond.update({ where: { id: pondId }, data: thresholdUpdates as Prisma.PondUpdateInput });
      }

      const entries = triggerType === "MAINTENANCE_SCHEDULE"
        ? scheduleEntries
        : [{ slot: null, scheduledAt: null as Date | null }];
      const rules = [];

      for (const entry of entries) {
        const rule = await tx.reminderRule.create({
          data: {
            name: entry.slot
              ? `${name} (${["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][entry.slot.dayOfWeek]} ${entry.slot.time})`
              : name,
            triggerType: triggerType as "DEVICE_METRIC" | "MAINTENANCE_SCHEDULE" | "WATER_QUALITY",
            pondId,
            parameter: triggerType === "WATER_QUALITY" ? legacyParameter : null,
            minimumValue: triggerType === "WATER_QUALITY" ? legacyMinimum : null,
            maximumValue: triggerType === "WATER_QUALITY" ? legacyMaximum : null,
            triggerItemId: null,
            actionMode,
            instruction,
            assignedToId: actionMode === "MANUAL" || actionMode === "BOTH" ? assignedToId : null,
            plannedIterationCount,
            feederDeviceId: actionMode === "MANUAL" ? null : feederDeviceId,
            maintenanceTask: triggerType === "MAINTENANCE_SCHEDULE" ? (typeof body.maintenanceTask === "string" && body.maintenanceTask.trim() ? body.maintenanceTask.trim() : name) : null,
            scheduledAt: entry.scheduledAt,
            nextRunAt: entry.scheduledAt,
            scheduleTimezone: typeof body.scheduleTimezone === "string" ? body.scheduleTimezone : TIME_ZONE,
            repeatIntervalMinutes: entry.slot ? WEEKLY_MINUTES : repeatIntervalMinutes,
            logicBetweenGroups: body.logicBetweenGroups === "OR" ? "OR" : "AND",
            createdById: auth.context.user.id,
            ...(conditionGroups.length ? {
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
            } : {}),
            ...(inventoryActions.length ? {
              inventoryActions: {
                create: await Promise.all(inventoryActions.map(async (action) => {
                  const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: action.itemId }, select: { unit: true } });
                  return { itemId: action.itemId, direction: action.direction, quantity: action.quantity, unitSnapshot: item.unit };
                })),
              },
            } : {}),
          },
          include: {
            conditionGroups: { include: { conditions: true } },
            inventoryActions: { include: { item: { select: { id: true, name: true, unit: true } } } },
          },
        });
        rules.push(rule);
        await tx.auditLog.create({
          data: {
            actorId: auth.context.user.id,
            action: "CREATE_REMINDER_RULE",
            entityType: "REMINDER_RULE",
            entityId: rule.id,
            afterData: { name: rule.name, triggerType: rule.triggerType, actionMode: rule.actionMode, pondId, hasClockCondition },
          },
        });
      }
      return rules;
    });

    const pushJobs = triggerType === "DEVICE_METRIC" ? await prisma.$transaction(async (tx) => {
      const jobs: ReminderPushJob[] = [];
      for (const rule of created) jobs.push(...await evaluateReminderRuleAgainstLatestReadings(tx, rule.id));
      return jobs;
    }) : [];

    const feederDispatch = await dispatchPendingFeederExecutions().catch((error) => {
      console.error("REMINDER_CREATE_FEEDER_DISPATCH_ERROR", error);
      return { checked: 0, sent: 0, failed: 0, waiting: 0 };
    });

    let sent = 0;
    let failed = 0;
    for (const job of pushJobs) {
      try {
        const result = await sendPushToUsers(job.userIds, job.payload);
        sent += result.sent;
        failed += result.failed;
      } catch (error) {
        failed += job.userIds.length;
        console.error("REMINDER_INITIAL_PUSH_ERROR", error);
      }
    }

    return NextResponse.json({
      success: true,
      data: created,
      createdCount: created.length,
      clockSchedulerRequired: hasClockCondition,
      notifications: { jobs: pushJobs.length, sent, failed },
      feederDispatch,
    }, { status: 201 });
  } catch (error) {
    console.error("CREATE_REMINDER_RULE", error);
    return apiError("Gagal menyimpan jadwal dan pengingat.", 500);
  }
}
