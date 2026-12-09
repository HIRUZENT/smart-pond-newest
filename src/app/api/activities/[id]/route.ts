import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { createInventoryLowAlertOnCrossing, type InventoryLowAlertJob } from "@/lib/inventory-low-alerts";
import { sendPushToUsers } from "@/lib/web-push";

type RouteContext = { params: Promise<{ id: string }> };
type JsonObject = Record<string, unknown>;

const ACTIVITY_STATUSES = ["TODO", "IN_PROGRESS", "COMPLETED"] as const;
const ACTIVITY_TYPES = [
  "FEEDING",
  "WATER_CHANGE",
  "WATER_ADDITION",
  "AERATOR_USE",
  "POND_CLEANING",
  "WATER_QUALITY_CHECK",
  "PROBIOTIC_TREATMENT",
  "FOLLOW_UP",
  "INVENTORY_ADJUSTMENT",
  "OTHER",
] as const;
const EXPENSE_CATEGORIES = [
  "FEED",
  "MEDICINE",
  "ELECTRICITY",
  "MAINTENANCE",
  "EQUIPMENT",
  "TRANSPORT",
  "OTHER",
] as const;

type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];
type ActivityType = (typeof ACTIVITY_TYPES)[number];
type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(value: unknown): string | null {
  return text(value) || null;
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isPositiveDecimal(value: number, scale: number): boolean {
  if (!Number.isFinite(value) || value <= 0) return false;
  const multiplier = 10 ** scale;
  return Math.abs(value * multiplier - Math.round(value * multiplier)) < 1e-7;
}

function isActivityStatus(value: unknown): value is ActivityStatus {
  return typeof value === "string" && ACTIVITY_STATUSES.includes(value as ActivityStatus);
}

function isActivityType(value: unknown): value is ActivityType {
  return typeof value === "string" && ACTIVITY_TYPES.includes(value as ActivityType);
}

const activityInclude = {
  pond: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  assignedTo: { select: { id: true, name: true } },
  performedBy: { select: { id: true, name: true } },
  responsibleDevice: { select: { id: true, name: true, type: true } },
  reminderEvent: {
    select: {
      id: true,
      triggerType: true,
      reason: true,
      occurredAt: true,
      parameter: true,
      observedValue: true,
      minimumValueSnapshot: true,
      maximumValueSnapshot: true,
      maintenanceTaskSnapshot: true,
      triggerItemNameSnapshot: true,
      inventoryStockSnapshot: true,
      inventoryMinimumSnapshot: true,
      inventoryUnitSnapshot: true,
    },
  },
  expenses: { orderBy: { spentAt: "desc" as const } },
  inventoryMovements: {
    include: {
      item: { select: { id: true, name: true, unit: true } },
      attachments: { select: { id: true, originalFileName: true, mimeType: true } },
    },
    orderBy: { occurredAt: "desc" as const },
  },
  statusHistory: {
    include: { changedBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" as const },
  },
  feederExecution: true,
};

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const data = await prisma.operationalActivity.findUnique({
    where: { id },
    include: activityInclude,
  });
  if (!data) return apiError("Aktivitas tidak ditemukan.", 404);

  return NextResponse.json({ success: true, data });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const parsedBody: unknown = await request.json().catch(() => null);
  if (!isObject(parsedBody)) return apiError("Data pembaruan aktivitas tidak valid.");
  const body = parsedBody;

  const existing = await prisma.operationalActivity.findUnique({
    where: { id },
    include: {
      feederExecution: true,
      inventoryMovements: { select: { id: true, source: true } },
      expenses: { select: { id: true } },
    },
  });
  if (!existing) return apiError("Aktivitas tidak ditemukan.", 404);
  if (existing.source === "AUTOMATIC" || existing.feederExecution) {
    return apiError("Aktivitas otomatis dikelola oleh proses perangkat dan tidak dapat diedit secara manual.", 409);
  }

  const title = body.title === undefined ? existing.title : text(body.title);
  const pondId = body.pondId === undefined ? existing.pondId : text(body.pondId);
  const activityType = body.activityType === undefined ? existing.activityType : body.activityType;
  const status = body.status === undefined ? existing.status : body.status;
  const activityAt = body.activityAt === undefined ? existing.activityAt : parseDate(body.activityAt);
  const instruction = body.instruction === undefined ? existing.instruction : optionalText(body.instruction);
  const description = body.description === undefined ? existing.description : optionalText(body.description);
  const assignedToId = body.assignedToId === undefined ? existing.assignedToId : optionalText(body.assignedToId);
  const performedById = body.performedById === undefined ? existing.performedById : optionalText(body.performedById);
  const responsibleDeviceId = body.responsibleDeviceId === undefined ? existing.responsibleDeviceId : optionalText(body.responsibleDeviceId);
  const performedAt = body.performedAt === undefined ? existing.performedAt : parseDate(body.performedAt);
  const completedAt = body.completedAt === undefined ? existing.completedAt : parseDate(body.completedAt);
  const actionTaken = body.actionTaken === undefined ? existing.actionTaken : optionalText(body.actionTaken);
  const result = body.result === undefined ? existing.result : optionalText(body.result);

  if (!title || title.length > 150 || !pondId || !isActivityType(activityType) || !isActivityStatus(status) || !activityAt) {
    return apiError("Nama tindakan, kolam, jenis aktivitas, status, dan waktu aktivitas wajib valid.");
  }
  if (status === "TODO" && (!instruction || (!assignedToId && !responsibleDeviceId))) {
    return apiError("Aktivitas Untuk Dilakukan wajib memiliki arahan dan petugas atau alat yang ditugaskan.");
  }
  if (status !== "TODO" && ((!performedById && !responsibleDeviceId) || !performedAt)) {
    return apiError("Aktivitas yang sedang atau telah dilakukan wajib memiliki petugas atau alat dan waktu mulai pelaksanaan.");
  }
  if (status === "COMPLETED" && !completedAt) {
    return apiError("Aktivitas Selesai wajib memiliki waktu selesai.");
  }
  if (performedAt && completedAt && completedAt < performedAt) {
    return apiError("Waktu selesai tidak boleh lebih awal daripada waktu mulai pelaksanaan.");
  }

  const expensesProvided = body.expenses !== undefined;
  const expenses = expensesProvided ? body.expenses : [];
  const movementsProvided = body.inventoryMovements !== undefined;
  const movements = movementsProvided ? body.inventoryMovements : [];
  if (expensesProvided && !Array.isArray(expenses)) {
    return apiError("Format rincian biaya tidak valid.");
  }
  if (movementsProvided && !Array.isArray(movements)) {
    return apiError("Format mutasi persediaan tidak valid.");
  }
  if (status === "TODO" && Array.isArray(expenses) && expenses.length > 0) {
    return apiError("Biaya tidak dapat dicatat pada aktivitas yang belum dilaksanakan.");
  }
  if (status === "TODO" && Array.isArray(movements) && movements.length > 0) {
    return apiError("Mutasi persediaan tidak dapat dicatat pada aktivitas yang belum dilaksanakan.");
  }
  if (status === "TODO" && (existing.inventoryMovements.length > 0 || existing.expenses.length > 0)) {
    return apiError("Aktivitas yang sudah memiliki biaya atau mutasi persediaan tidak dapat dikembalikan menjadi draf.", 409);
  }
  const hasExistingInventoryMovement = existing.inventoryMovements.length > 0;
  if (activityType === "INVENTORY_ADJUSTMENT" && status === "COMPLETED" && !hasExistingInventoryMovement && Array.isArray(movements) && movements.length === 0) {
    return apiError("Aktivitas penyesuaian persediaan harus memiliki minimal satu mutasi barang.");
  }

  const reminderEventId = body.reminderEventId === undefined
    ? existing.reminderEventId
    : optionalText(body.reminderEventId);

  try {
    const transactionResult = await prisma.$transaction(async (tx) => {
      const movementIdByClientKey: Record<string, string> = {};
      const inventoryLowAlerts: InventoryLowAlertJob[] = [];
      const stockChanges = new Map<string, {
        item: { id: string; name: string; unit: string; minimumStock: number };
        beforeStock: number;
        afterStock: number;
        transitionId: string;
      }>();
      const pond = await tx.pond.findFirst({
        where: { id: pondId, deletedAt: null },
        select: { id: true, isActive: true },
      });
      if (!pond || !pond.isActive) throw new Error("POND_NOT_FOUND");

      const userIds = [...new Set([assignedToId, status === "TODO" ? null : performedById].filter((value): value is string => Boolean(value)))];
      if (userIds.length) {
        const activeUsers = await tx.user.findMany({
          where: { id: { in: userIds }, isActive: true },
          select: { id: true },
        });
        if (activeUsers.length !== userIds.length) throw new Error("USER_NOT_FOUND");
      }
      if (responsibleDeviceId) {
        const device = await tx.device.findFirst({
          where: { id: responsibleDeviceId, isActive: true, pondId },
          select: { id: true },
        });
        if (!device) throw new Error("DEVICE_NOT_FOUND");
      }

      if (reminderEventId) {
        const reminder = await tx.reminderEvent.findUnique({
          where: { id: reminderEventId },
          select: { id: true, pondId: true },
        });
        if (!reminder) throw new Error("REMINDER_NOT_FOUND");
        if (reminder.pondId && reminder.pondId !== pondId) throw new Error("REMINDER_POND_MISMATCH");
      }

      const updated = await tx.operationalActivity.update({
        where: { id },
        data: {
          title,
          pondId,
          activityType,
          activityAt,
          reminderEventId,
          instruction,
          description,
          assignedToId,
          status,
          performedById: status === "TODO" ? null : performedById,
          responsibleDeviceId,
          performedAt: status === "TODO" ? null : performedAt,
          actionTaken: status === "TODO" ? null : actionTaken,
          result: status === "TODO" ? null : result,
          completedAt: status === "COMPLETED" ? completedAt : null,
        },
      });

      if (status !== existing.status) {
        await tx.activityStatusHistory.create({
          data: {
            activityId: id,
            fromStatus: existing.status,
            toStatus: status,
            note: optionalText(body.statusNote) ?? "Status tindak lanjut diperbarui",
            changedById: auth.context.user.id,
          },
        });
      }

      if (expensesProvided && Array.isArray(expenses)) {
        await tx.activityExpense.deleteMany({ where: { activityId: id } });
        for (const rawExpense of expenses) {
          if (!isObject(rawExpense)) throw new Error("INVALID_EXPENSE");
          const category = rawExpense.category;
          const amount = Number(rawExpense.amount);
          const spentAt = rawExpense.spentAt === null || rawExpense.spentAt === undefined
            ? activityAt
            : parseDate(rawExpense.spentAt);
          if (
            typeof category !== "string" ||
            !EXPENSE_CATEGORIES.includes(category as ExpenseCategory) ||
            !isPositiveDecimal(amount, 2) ||
            !spentAt
          ) {
            throw new Error("INVALID_EXPENSE");
          }
          await tx.activityExpense.create({
            data: {
              activityId: id,
              category: category as ExpenseCategory,
              amount,
              spentAt,
              description: optionalText(rawExpense.description),
            },
          });
        }
      }

      if (movementsProvided && Array.isArray(movements)) {
        for (const rawMovement of movements) {
          if (!isObject(rawMovement)) throw new Error("INVALID_MOVEMENT");
          const itemId = text(rawMovement.itemId);
          const direction = rawMovement.direction;
          const quantity = Number(rawMovement.quantity);
          if (
            !itemId ||
            (direction !== "IN" && direction !== "OUT") ||
            !isPositiveDecimal(quantity, 3)
          ) {
            throw new Error("INVALID_MOVEMENT");
          }

          const item = await tx.inventoryItem.findUnique({
            where: { id: itemId },
            select: { id: true, name: true, unit: true, isActive: true, minimumStock: true },
          });
          if (!item || !item.isActive) throw new Error("ITEM_NOT_FOUND");

          if (direction === "OUT") {
            const changed = await tx.inventoryItem.updateMany({
              where: { id: item.id, isActive: true, currentStock: { gte: quantity } },
              data: { currentStock: { decrement: quantity } },
            });
            if (changed.count !== 1) throw new Error("INSUFFICIENT_STOCK");
          } else {
            await tx.inventoryItem.update({
              where: { id: item.id },
              data: { currentStock: { increment: quantity } },
            });
          }

          const updatedItem = await tx.inventoryItem.findUniqueOrThrow({
            where: { id: item.id },
            select: { currentStock: true, minimumStock: true },
          });
          const balanceAfter = Number(updatedItem.currentStock);
          const balanceBefore = direction === "OUT"
            ? balanceAfter + quantity
            : balanceAfter - quantity;

          const createdMovement = await tx.inventoryMovement.create({
            data: {
              itemId: item.id,
              activityId: id,
              direction,
              source: "MANUAL",
              quantity,
              unitSnapshot: item.unit,
              balanceBefore,
              balanceAfter,
              note: optionalText(rawMovement.note),
              occurredAt: activityAt,
              createdById: auth.context.user.id,
            },
            select: { id: true },
          });
          if (typeof rawMovement.clientKey === "string" && rawMovement.clientKey.trim()) {
            movementIdByClientKey[rawMovement.clientKey] = createdMovement.id;
          }
          const existingChange = stockChanges.get(item.id);
          if (existingChange) {
            existingChange.afterStock = balanceAfter;
            existingChange.transitionId = createdMovement.id;
            existingChange.item.minimumStock = Number(updatedItem.minimumStock);
          } else {
            stockChanges.set(item.id, {
              item: { id: item.id, name: item.name, unit: item.unit, minimumStock: Number(updatedItem.minimumStock) },
              beforeStock: balanceBefore,
              afterStock: balanceAfter,
              transitionId: createdMovement.id,
            });
          }
        }
      }

      for (const change of stockChanges.values()) {
        const lowAlerts = await createInventoryLowAlertOnCrossing(tx, {
          ...change,
          actorId: auth.context.user.id,
        });
        if (lowAlerts.length) inventoryLowAlerts.push(...lowAlerts);
      }

      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "UPDATE_ACTIVITY",
          entityType: "OPERATIONAL_ACTIVITY",
          entityId: id,
        },
      });

      const data = await tx.operationalActivity.findUniqueOrThrow({
        where: { id: updated.id },
        include: activityInclude,
      });
      return { data, movementIdByClientKey, inventoryLowAlerts };
    });

    for (const alert of transactionResult.inventoryLowAlerts) {
      if (!alert.userIds.length) continue;
      try {
        await sendPushToUsers(alert.userIds, {
          title: "SMART-POND - Stok Minimum",
          body: alert.reason.slice(0, 180),
          url: `/activities/new?reminderEventId=${encodeURIComponent(alert.eventId)}`,
          tag: `reminder-${alert.eventId}`,
        });
      } catch (pushError) {
        console.error("INVENTORY_LOW_PUSH_ERROR", pushError);
      }
    }

    return NextResponse.json({ success: true, ...transactionResult });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    if (message === "POND_NOT_FOUND") return apiError("Kolam tidak ditemukan atau tidak aktif.", 404);
    if (message === "USER_NOT_FOUND") return apiError("Petugas tidak ditemukan atau tidak aktif.", 404);
    if (message === "DEVICE_NOT_FOUND") return apiError("Perangkat tidak ditemukan, tidak aktif, atau bukan milik kolam yang dipilih.", 404);
    if (message === "REMINDER_NOT_FOUND") return apiError("Pengingat terkait tidak ditemukan.", 404);
    if (message === "REMINDER_POND_MISMATCH") return apiError("Pengingat tidak terkait dengan kolam yang dipilih.");
    if (message === "INVALID_EXPENSE") return apiError("Rincian pengeluaran tidak valid.");
    if (message === "INVALID_MOVEMENT") return apiError("Rincian mutasi barang tidak valid.");
    if (message === "ITEM_NOT_FOUND") return apiError("Barang tidak ditemukan atau tidak aktif.", 404);
    if (message === "INSUFFICIENT_STOCK") return apiError("Stok tidak mencukupi untuk aktivitas ini.", 409);
    console.error("UPDATE_ACTIVITY", cause);
    return apiError("Gagal memperbarui aktivitas.", 500);
  }
}
