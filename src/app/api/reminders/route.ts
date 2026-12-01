import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { evaluateReminderRuleAgainstLatestReadings } from "@/lib/reminder-condition-evaluator";
import { sendPushToUsers } from "@/lib/web-push";

const WATER_PARAMETERS = ["PH", "TEMPERATURE", "TDS"] as const;
const OPERATORS = ["LT", "LTE", "GT", "GTE", "EQ", "NEQ", "BETWEEN", "OUTSIDE_RANGE"] as const;
const EXPENSE_DIRECTIONS = ["IN", "OUT"] as const;
const WEEKLY_MINUTES = 7 * 24 * 60;
const TIME_ZONE = "Asia/Jakarta";

type JsonObject = Record<string, unknown>;
type WaterParameter = (typeof WATER_PARAMETERS)[number];
type ConditionInput = {
  source: "WATER_QUALITY";
  parameter: WaterParameter;
  metricKey?: string;
  operator: (typeof OPERATORS)[number];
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
type ScheduleSlot = { dayOfWeek: number; time: string };

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): boolean {
  return (typeof value === "number" || typeof value === "string") && String(value).trim() !== "" && Number.isFinite(Number(value));
}

function getJakartaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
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
  const todayUtc = Date.UTC(year, month - 1, day);
  const currentDayOfWeek = new Date(todayUtc).getUTCDay();
  let dayOffset = (dayOfWeek - currentDayOfWeek + 7) % 7;
  let candidate = new Date(Date.UTC(year, month - 1, day + dayOffset, hour - 7, minute));
  if (candidate.getTime() <= now.getTime()) {
    dayOffset += 7;
    candidate = new Date(Date.UTC(year, month - 1, day + dayOffset, hour - 7, minute));
  }
  return candidate;
}

async function normalizeInventoryActions(
  raw: unknown,
): Promise<InventoryActionInput[]> {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error("INVALID_INVENTORY_ACTIONS");
  const result: InventoryActionInput[] = [];
  for (const action of raw) {
    if (!isObject(action)) throw new Error("INVALID_INVENTORY_ACTIONS");
    const direction = action.direction;
    const itemId = typeof action.itemId === "string" ? action.itemId.trim() : "";
    const quantity = Number(action.quantity);
    const quantityText = String(action.quantity);
    const decimalPart = quantityText.split(".")[1] ?? "";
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

export async function GET() {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const data = await prisma.reminderRule.findMany({
    include: {
      pond: { select: { id: true, name: true, description: true } },
      triggerItem: { select: { id: true, name: true, currentStock: true, minimumStock: true, unit: true } },
      feederDevice: { select: { id: true, name: true, deviceCode: true, isActive: true, feederDoseGramsPerThrow: true } },
      feedItem: { select: { id: true, name: true, unit: true, currentStock: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      conditionGroups: { include: { conditions: true }, orderBy: { groupOrder: "asc" } },
      inventoryActions: { include: { item: { select: { id: true, name: true, unit: true } } }, orderBy: { createdAt: "asc" } },
      _count: { select: { events: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ success: true, data });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const parsed: unknown = await request.json().catch(() => null);
  if (!isObject(parsed)) return apiError("Data pengingat tidak valid.");
  const body = parsed;

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const triggerType = body.triggerType;
  const pondId = typeof body.pondId === "string" ? body.pondId : "";
  const instruction = typeof body.instruction === "string" ? body.instruction.trim() : "";
  const assignedToId = typeof body.assignedToId === "string" && body.assignedToId ? body.assignedToId : null;
  const actionMode = body.actionMode === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL";

  if (!name || name.length > 150 || !["DEVICE_METRIC", "MAINTENANCE_SCHEDULE"].includes(String(triggerType))) {
    return apiError("Nama dan jenis pengingat wajib valid.");
  }
  if (!pondId) return apiError("Kolam sasaran wajib dipilih.");
  if (!instruction) return apiError("Instruksi tindakan wajib diisi.");

  const pond = await prisma.pond.findFirst({ where: { id: pondId, isActive: true }, select: { id: true } });
  if (!pond) return apiError("Kolam tidak ditemukan atau tidak aktif.", 404);

  if (actionMode === "MANUAL") {
    if (!assignedToId) return apiError("Pengguna yang ditugaskan wajib dipilih.");
    const assignee = await prisma.user.findFirst({ where: { id: assignedToId, role: { in: ["ADMIN", "PENGELOLA"] }, isActive: true }, select: { id: true } });
    if (!assignee) return apiError("Pelaksana harus merupakan akun pengguna aktif.", 404);
  }

  let feederDeviceId: string | null = null;
  let feedItemId: string | null = null;
  let throwCount: number | null = null;
  if (actionMode === "AUTOMATIC") {
    feederDeviceId = typeof body.feederDeviceId === "string" ? body.feederDeviceId : null;
    feedItemId = typeof body.feedItemId === "string" ? body.feedItemId : null;
    throwCount = Number(body.throwCount);
    if (!feederDeviceId || !feedItemId || !Number.isInteger(throwCount) || throwCount < 1) {
      return apiError("Perangkat feeder, jenis pakan, dan jumlah lemparan wajib valid.");
    }
    const feeder = await prisma.device.findFirst({
      where: { id: feederDeviceId, pondId, type: "FEEDER", isActive: true },
      select: { id: true, feederDoseGramsPerThrow: true },
    });
    if (!feeder) return apiError("Auto-Feeder tidak ditemukan, tidak aktif, atau bukan milik kolam yang dipilih.", 404);
    if (!feeder.feederDoseGramsPerThrow || Number(feeder.feederDoseGramsPerThrow) <= 0) {
      return apiError("Takaran gram per lemparan Auto-Feeder belum dikonfigurasi di FR-7.");
    }
    const feedItem = await prisma.inventoryItem.findFirst({ where: { id: feedItemId, isActive: true }, select: { id: true } });
    if (!feedItem) return apiError("Barang pakan tidak ditemukan atau tidak aktif.", 404);
  }

  let inventoryActions: InventoryActionInput[];
  try {
    inventoryActions = await normalizeInventoryActions(body.inventoryActions);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVENTORY_ITEM_NOT_FOUND") return apiError("Salah satu barang pada template mutasi tidak ditemukan atau tidak aktif.", 404);
    return apiError("Template pemasukan/pengeluaran barang tidak valid.");
  }
  if (actionMode === "AUTOMATIC" && inventoryActions.length > 0) {
    return apiError("Mutasi stok Auto-Feeder dihitung dari hasil lemparan yang berhasil dikonfirmasi, bukan dari template mutasi manual.");
  }

  const plannedIterationCount = Number(body.plannedIterationCount ?? 1);
  if (!Number.isInteger(plannedIterationCount) || plannedIterationCount < 1) return apiError("Jumlah iterasi pelaksanaan minimal 1.");

  if (triggerType === "DEVICE_METRIC") {
    if (actionMode !== "MANUAL") return apiError("Pengingat kondisi sensor pada konfigurasi ini ditindaklanjuti oleh Pengelola; jadwal Auto-Feeder dibuat melalui pemicu jadwal.");
    if (!Array.isArray(body.conditionGroups) || body.conditionGroups.length === 0) return apiError("Minimal satu indikator sensor harus dikonfigurasi.");
    for (const [groupIndex, group] of body.conditionGroups.entries()) {
      if (!isObject(group) || !Array.isArray(group.conditions) || group.conditions.length === 0) return apiError(`Grup sensor ${groupIndex + 1} tidak valid.`);
      for (const [conditionIndex, condition] of group.conditions.entries()) {
        const prefix = `Indikator ${conditionIndex + 1} pada grup ${groupIndex + 1}`;
        if (!isObject(condition) || condition.source !== "WATER_QUALITY" || !WATER_PARAMETERS.includes(condition.parameter as WaterParameter)) {
          return apiError(`${prefix}: indikator hanya boleh pH, suhu, atau TDS.`);
        }
        if (!OPERATORS.includes(condition.operator as (typeof OPERATORS)[number]) || !isFiniteNumber(condition.value)) return apiError(`${prefix}: operator atau nilai tidak valid.`);
        if (["BETWEEN", "OUTSIDE_RANGE"].includes(String(condition.operator)) && !isFiniteNumber(condition.upperValue)) return apiError(`${prefix}: batas kedua wajib diisi.`);
        if (condition.operator === "OUTSIDE_RANGE" && Number(condition.value) >= Number(condition.upperValue)) return apiError(`${prefix}: batas minimum harus lebih kecil dari batas maksimum.`);
      }
    }
  }

  if (triggerType === "MAINTENANCE_SCHEDULE") {
    if (!Array.isArray(body.scheduleSlots) || body.scheduleSlots.length === 0 || body.scheduleSlots.length > 21) {
      return apiError("Pilih minimal satu kombinasi hari dan jam jadwal.");
    }
    for (const slot of body.scheduleSlots) {
      if (!isObject(slot) || !isFiniteNumber(slot.dayOfWeek) || !Number.isInteger(Number(slot.dayOfWeek)) || Number(slot.dayOfWeek) < 0 || Number(slot.dayOfWeek) > 6 || typeof slot.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time)) {
        return apiError("Kombinasi hari dan jam jadwal tidak valid.");
      }
    }
    const slotKeys = (body.scheduleSlots as unknown[]).map((slot) => `${(slot as JsonObject).dayOfWeek}:${(slot as JsonObject).time}`);
    if (new Set(slotKeys).size !== slotKeys.length) return apiError("Kombinasi hari dan jam tidak boleh duplikat.");
  }

  const slots: ScheduleSlot[] = triggerType === "MAINTENANCE_SCHEDULE"
    ? (body.scheduleSlots as JsonObject[]).map((slot) => ({ dayOfWeek: Number(slot.dayOfWeek), time: String(slot.time) }))
    : [];

  const conditionGroups = triggerType === "DEVICE_METRIC"
    ? body.conditionGroups as ConditionGroupInput[]
    : [];

  try {
    const created = await prisma.$transaction(async (tx) => {
      const rules = [];
      if (triggerType === "DEVICE_METRIC") {
        // IF-2 reads one canonical active water-quality configuration per pond.
        // Replacing it avoids merging conflicting pH/temperature/TDS thresholds.
        await tx.reminderRule.updateMany({
          where: { pondId, triggerType: { in: ["DEVICE_METRIC", "WATER_QUALITY"] }, isActive: true },
          data: { isActive: false },
        });
      }
      const scheduleEntries = triggerType === "MAINTENANCE_SCHEDULE"
        ? slots.map((slot) => ({ slot, scheduledAt: nextWeeklyOccurrence(slot.dayOfWeek, slot.time) }))
        : [{ slot: null, scheduledAt: null }];

      for (const entry of scheduleEntries) {
        const rule = await tx.reminderRule.create({
          data: {
            name: triggerType === "MAINTENANCE_SCHEDULE" && entry.slot
              ? `${name} (${["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][entry.slot.dayOfWeek]} ${entry.slot.time})`
              : name,
            triggerType: triggerType as "DEVICE_METRIC" | "MAINTENANCE_SCHEDULE",
            pondId,
            actionMode,
            instruction,
            assignedToId: actionMode === "MANUAL" ? assignedToId : null,
            plannedIterationCount,
            feederDeviceId: actionMode === "AUTOMATIC" ? feederDeviceId : null,
            feedItemId: actionMode === "AUTOMATIC" ? feedItemId : null,
            throwCount: actionMode === "AUTOMATIC" ? throwCount : null,
            maintenanceTask: triggerType === "MAINTENANCE_SCHEDULE" ? name : null,
            scheduledAt: entry.scheduledAt,
            nextRunAt: entry.scheduledAt,
            scheduleTimezone: TIME_ZONE,
            repeatIntervalMinutes: triggerType === "MAINTENANCE_SCHEDULE" ? WEEKLY_MINUTES : null,
            logicBetweenGroups: body.logicBetweenGroups === "AND" ? "AND" : "OR",
            createdById: auth.context.user.id,
            ...(conditionGroups.length > 0 ? {
              conditionGroups: {
                create: conditionGroups.map((group, groupIndex) => ({
                  label: group.label || `Parameter ${groupIndex + 1}`,
                  groupOrder: Number(group.groupOrder ?? groupIndex + 1),
                  logicOperator: group.logicOperator === "AND" ? "AND" : "OR",
                  conditions: {
                    create: group.conditions.map((condition) => ({
                      source: "WATER_QUALITY",
                      parameter: condition.parameter,
                      metricKey: condition.parameter,
                      operator: condition.operator,
                      value: Number(condition.value),
                      upperValue: condition.upperValue == null ? null : Number(condition.upperValue),
                      unit: condition.unit ?? (condition.parameter === "PH" ? "pH" : condition.parameter === "TEMPERATURE" ? "°C" : "mg/L"),
                    })),
                  },
                })),
              },
            } : {}),
            ...(inventoryActions.length > 0 ? {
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
            afterData: { name: rule.name, triggerType: rule.triggerType, actionMode: rule.actionMode, pondId },
          },
        });
      }
      return rules;
    });

    const pushJobs = triggerType === "DEVICE_METRIC"
      ? await prisma.$transaction(async (tx) => {
          const jobs = [];
          for (const rule of created) jobs.push(...await evaluateReminderRuleAgainstLatestReadings(tx, rule.id));
          return jobs;
        })
      : [];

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
      notifications: { jobs: pushJobs.length, sent, failed },
    }, { status: 201 });
  } catch (error) {
    console.error("CREATE_REMINDER_RULE", error);
    return apiError("Gagal menyimpan jadwal dan pengingat.", 500);
  }
}
