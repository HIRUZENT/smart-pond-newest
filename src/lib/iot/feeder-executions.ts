import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getFirebaseDatabase,
  isDevicePresenceOnline,
  readDevicePresence,
  writeFeederCommand,
  writeFeederCommandResult,
} from "@/lib/iot/firebase-admin";
import { createInventoryLowAlertOnCrossing } from "@/lib/inventory-low-alerts";
import { sendPushToUsers } from "@/lib/web-push";

const GRAM_UNITS = new Set(["g", "gr", "gram", "grams"]);

export function isGramInventoryUnit(unit: string | null | undefined): boolean {
  return Boolean(unit && GRAM_UNITS.has(unit.trim().toLowerCase()));
}

type CreateAutomaticExecutionInput = {
  eventId: string;
  ruleId: string;
  occurredAt: Date;
  reason: string;
};

/**
 * Creates the automatic activity and feeder execution in the same MySQL
 * transaction as the reminder event. No physical command is sent here; the
 * dispatcher sends it only after the transaction commits.
 */
export async function createAutomaticFeederExecution(
  tx: Prisma.TransactionClient,
  input: CreateAutomaticExecutionInput,
): Promise<{ executionId: string | null; activityId: string | null; ready: boolean; error?: string }> {
  const rule = await tx.reminderRule.findUnique({
    where: { id: input.ruleId },
    include: {
      feederDevice: true,
      feedItem: true,
      assignedTo: { select: { id: true } },
    },
  });

  if (!rule || (rule.actionMode !== "AUTOMATIC" && rule.actionMode !== "BOTH")) {
    return { executionId: null, activityId: null, ready: false };
  }

  const existingExecution = await tx.feederExecution.findUnique({
    where: { reminderEventId: input.eventId },
    select: { id: true, status: true, activityId: true },
  });
  if (existingExecution) {
    return {
      executionId: existingExecution.id,
      activityId: existingExecution.activityId,
      ready: existingExecution.status === "PENDING" || existingExecution.status === "SENT",
    };
  }
  const existingActivity = await tx.operationalActivity.findUnique({
    where: { reminderEventId: input.eventId },
    select: { id: true },
  });

  const pond = rule.pondId
    ? await tx.pond.findUnique({ where: { id: rule.pondId }, select: { id: true, name: true, isActive: true } })
    : null;
  const device = rule.feederDevice;
  const feedItem = rule.feedItem;

  let createdById = rule.createdById ?? rule.assignedToId ?? null;
  if (createdById) {
    const creator = await tx.user.findFirst({
      where: { id: createdById, isActive: true },
      select: { id: true },
    });
    if (!creator) createdById = null;
  }
  if (!createdById) {
    const fallbackUser = await tx.user.findFirst({
      where: { isActive: true, role: { in: ["ADMIN", "PENGELOLA"] } },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    createdById = fallbackUser?.id ?? null;
  }

  if (!pond || !createdById) {
    return {
      executionId: null,
      activityId: null,
      ready: false,
      error: !pond ? "Kolam untuk Auto-Feeder tidak tersedia." : "Tidak ada akun aktif untuk mencatat aktivitas otomatis.",
    };
  }

  let failureCode: string | null = null;
  let failureMessage: string | null = null;
  const throwCount = rule.throwCount;
  const dose = device?.feederDoseGramsPerThrow == null
    ? null
    : Number(device.feederDoseGramsPerThrow);

  if (!pond.isActive) {
    failureCode = "POND_INACTIVE";
    failureMessage = "Kolam tidak aktif. Auto-Feeder tidak dijalankan.";
  } else if (!device || device.type !== "FEEDER" || device.pondId !== pond.id || !device.isActive) {
    failureCode = "FEEDER_UNAVAILABLE";
    failureMessage = "Perangkat Auto-Feeder tidak ditemukan, tidak aktif, atau tidak terhubung ke kolam ini.";
  } else if (!feedItem || !feedItem.isActive) {
    failureCode = "FEED_ITEM_UNAVAILABLE";
    failureMessage = "Jenis pakan tidak ditemukan atau tidak aktif.";
  } else if (!Number.isInteger(throwCount) || !throwCount || throwCount < 1) {
    failureCode = "INVALID_THROW_COUNT";
    failureMessage = "Jumlah lemparan Auto-Feeder tidak valid.";
  } else if (dose === null || !Number.isFinite(dose) || dose <= 0) {
    failureCode = "DOSE_NOT_CONFIGURED";
    failureMessage = "Takaran gram per lemparan belum dikonfigurasi.";
  } else if (!isGramInventoryUnit(feedItem.unit)) {
    failureCode = "FEED_UNIT_NOT_GRAM";
    failureMessage = `Satuan barang pakan harus menggunakan gram (g), sedangkan satuan saat ini ${feedItem.unit}.`;
  } else {
    const requiredGrams = dose * throwCount;
    // Serialize feeder reservations per inventory item. Without this lock, two
    // schedules could both observe the same stock and dispatch more feed than
    // the inventory can cover before either device callback is received.
    const stockRows = await tx.$queryRaw<Array<{ currentStock: string | number }>>`
      SELECT currentStock
      FROM inventory_items
      WHERE id = ${feedItem.id}
      FOR UPDATE
    `;
    const outstandingExecutions = await tx.$queryRaw<Array<{
      doseGramsPerThrow: string | number | null;
      targetThrowCount: number;
    }>>`
      SELECT doseGramsPerThrow, targetThrowCount
      FROM feeder_executions
      WHERE feedItemId = ${feedItem.id}
        AND status IN ('PENDING', 'SENT')
      FOR UPDATE
    `;
    const currentStock = Number(stockRows[0]?.currentStock ?? 0);
    const reservedGrams = outstandingExecutions.reduce((total, pending) => {
      return total + Number(pending.doseGramsPerThrow ?? 0) * Number(pending.targetThrowCount ?? 0);
    }, 0);
    const availableGrams = Math.max(0, currentStock - reservedGrams);
    if (availableGrams < requiredGrams) {
      failureCode = "INSUFFICIENT_STOCK";
      failureMessage = `Stok pakan tidak mencukupi setelah memperhitungkan jadwal feeder yang masih berjalan. Dibutuhkan ${requiredGrams} ${feedItem.unit}, tersedia ${availableGrams} ${feedItem.unit}.`;
    }
  }

  const activity = existingActivity ?? await tx.operationalActivity.create({
    data: {
      pondId: pond.id,
      reminderEventId: input.eventId,
      title: rule.name.slice(0, 150),
      activityType: "FEEDING",
      source: "AUTOMATIC",
      status: "TODO",
      activityAt: input.occurredAt,
      instruction: rule.instruction,
      description: input.reason,
      assignedToId: rule.actionMode === "BOTH" ? rule.assignedToId : null,
      responsibleDeviceId: device?.id ?? null,
      errorMessage: failureMessage,
      createdById,
    },
    select: { id: true },
  });

  if (!existingActivity) {
    await tx.activityStatusHistory.create({
      data: {
        activityId: activity.id,
        toStatus: "TODO",
        note: failureMessage ?? "Menunggu eksekusi Auto-Feeder dan konfirmasi perangkat.",
        changedById: createdById,
      },
    });
  }

  if (!device || !pond.id) {
    return { executionId: null, activityId: activity.id, ready: false, error: failureMessage ?? "Perangkat feeder tidak tersedia." };
  }

  const execution = await tx.feederExecution.create({
    data: {
      reminderEventId: input.eventId,
      activityId: activity.id,
      pondId: pond.id,
      deviceId: device.id,
      feedItemId: feedItem?.id ?? null,
      deviceCodeSnapshot: device.deviceCode,
      deviceNameSnapshot: device.name,
      feedItemNameSnapshot: feedItem?.name ?? null,
      feedItemUnitSnapshot: feedItem?.unit ?? null,
      idempotencyKey: `FEEDER:${input.eventId}`,
      targetThrowCount: Number.isInteger(throwCount) && throwCount && throwCount > 0 ? throwCount : 1,
      doseGramsPerThrow: dose !== null && Number.isFinite(dose) && dose > 0 ? dose : null,
      status: failureCode ? "FAILED" : "PENDING",
      errorCode: failureCode,
      errorMessage: failureMessage,
      requestPayload: {
        command: "FEED",
        throwCount: Number.isInteger(throwCount) && throwCount && throwCount > 0 ? throwCount : 1,
        feedItemId: feedItem?.id ?? null,
      },
    },
    select: { id: true, status: true },
  });
  await tx.feederExecution.update({
    where: { id: execution.id },
    data: {
      requestPayload: {
        command: "FEED",
        executionId: execution.id,
        idempotencyKey: `FEEDER:${input.eventId}`,
        throwCount: Number.isInteger(throwCount) && throwCount && throwCount > 0 ? throwCount : 1,
        feedItemId: feedItem?.id ?? null,
      },
    },
  });

  return {
    executionId: execution.id,
    activityId: activity.id,
    ready: execution.status === "PENDING",
    error: failureMessage ?? undefined,
  };
}

async function failExecution(
  executionId: string,
  code: string,
  message: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const execution = await tx.feederExecution.findUnique({
      where: { id: executionId },
      select: { id: true, status: true, activityId: true },
    });
    if (!execution || execution.status !== "PENDING") return;

    await tx.feederExecution.update({
      where: { id: executionId },
      data: { status: "FAILED", errorCode: code, errorMessage: message, completedAt: new Date() },
    });
    if (execution.activityId) {
      await tx.operationalActivity.update({
        where: { id: execution.activityId },
        data: { status: "TODO", errorMessage: message, result: message },
      });
    }
  });
}

/** Dispatches committed PENDING executions to the Firebase RTDB command queue. */
export async function dispatchPendingFeederExecutions(limit = 100): Promise<{
  checked: number;
  sent: number;
  failed: number;
  waiting: number;
}> {
  const pending = await prisma.feederExecution.findMany({
    where: { status: "PENDING" },
    include: {
      device: { select: { id: true, name: true, deviceCode: true, type: true, isActive: true, pondId: true } },
      pond: { select: { id: true, isActive: true } },
    },
    orderBy: { requestedAt: "asc" },
    take: limit,
  });

  let sent = 0;
  let failed = 0;
  let waiting = 0;

  for (const execution of pending) {
    if (
      !execution.device.isActive ||
      execution.device.type !== "FEEDER" ||
      execution.device.pondId !== execution.pondId ||
      !execution.pond.isActive
    ) {
      await failExecution(execution.id, "DEVICE_OR_POND_INACTIVE", "Kolam atau perangkat Auto-Feeder tidak aktif. Perintah tidak dikirim.");
      failed++;
      continue;
    }

    let presence;
    try {
      presence = await readDevicePresence(execution.device.deviceCode);
    } catch (error) {
      console.error("FEEDER_PRESENCE_CHECK_ERROR", { executionId: execution.id, error });
      waiting++;
      continue;
    }

    if (!isDevicePresenceOnline(presence)) {
      await failExecution(execution.id, "DEVICE_OFFLINE", "Auto-Feeder sedang offline ketika jadwal dijalankan. Perintah tidak dikirim.");
      failed++;
      continue;
    }

    const command = {
      executionId: execution.id,
      idempotencyKey: execution.idempotencyKey,
      command: "FEED" as const,
      throwCount: execution.targetThrowCount,
      feedItemId: execution.feedItemId,
      feedItemName: execution.feedItemNameSnapshot,
      doseGramsPerThrow: execution.doseGramsPerThrow === null ? null : Number(execution.doseGramsPerThrow),
      issuedAt: Date.now(),
      status: "PENDING" as const,
    };

    try {
      await writeFeederCommand(execution.device.deviceCode, command);
      const updated = await prisma.feederExecution.updateMany({
        where: { id: execution.id, status: "PENDING" },
        data: {
          status: "SENT",
          commandSentAt: new Date(),
          requestPayload: command,
          errorCode: null,
          errorMessage: null,
        },
      });
      if (updated.count === 1) sent++;
    } catch (error) {
      // A transient Firebase error leaves the execution PENDING. The next
      // scheduler tick retries the same idempotent execution ID.
      waiting++;
      console.error("FEEDER_COMMAND_DISPATCH_ERROR", { executionId: execution.id, error });
    }
  }

  return { checked: pending.length, sent, failed, waiting };
}

export async function claimFeederCommands(
  deviceCode: string,
  leaseMs = 60_000,
): Promise<Record<string, unknown>[]> {
  const ref = getFirebaseDatabase().ref(`devices/${deviceCode}/commands`);
  const snapshot = await ref.get();
  const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
  if (!raw) return [];

  const now = Date.now();
  const claimed: Record<string, unknown>[] = [];
  for (const [executionId, command] of Object.entries(raw)) {
    if (!command || command.command !== "FEED") continue;
    const status = String(command.status ?? "PENDING");
    const leaseUntil = Number(command.leaseUntil ?? 0);
    const uncompletedLegacyAcknowledgement =
      status === "ACKNOWLEDGED" &&
      command.result == null &&
      command.completedAt == null;
    if (
      !(status === "PENDING" || uncompletedLegacyAcknowledgement) ||
      leaseUntil > now
    ) continue;

    const result = await ref.child(executionId).transaction((current) => {
      // Returning the current value from a null/invalid first callback lets
      // Firebase Admin retry with the server snapshot instead of aborting the
      // transaction before it has seen the queued command.
      if (!current) return current;
      if (typeof current !== "object") return current;
      const currentStatus = String(current.status ?? "PENDING");
      const currentLeaseUntil = Number(current.leaseUntil ?? 0);
      const currentUncompletedLegacyAcknowledgement =
        currentStatus === "ACKNOWLEDGED" &&
        current.result == null &&
        current.completedAt == null;
      if (
        !(currentStatus === "PENDING" || currentUncompletedLegacyAcknowledgement) ||
        currentLeaseUntil > now
      ) return;
      return {
        ...current,
        status: "PENDING",
        acknowledgedAt: null,
        polledAt: now,
        leaseUntil: now + leaseMs,
      };
    });

    const value = result.snapshot.val() as Record<string, unknown> | null;
    if (
      result.committed &&
      value?.status === "PENDING" &&
      Number(value.polledAt) >= now
    ) {
      claimed.push({ ...value, executionId });
    }
  }

  return claimed;
}

export async function applyFeederExecutionResult(input: {
  executionId: string;
  deviceId: string;
  status: "SUCCEEDED" | "PARTIAL" | "FAILED" | "UNKNOWN";
  confirmedSuccessfulThrows: number | null;
  externalExecutionId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  responsePayload: Prisma.InputJsonValue;
}): Promise<{ duplicate: boolean; status: "SUCCEEDED" | "PARTIAL" | "FAILED" | "UNKNOWN"; lowStockAlertUserIds: string[]; lowStockAlertEventId: string | null }> {
  const result = await prisma.$transaction(async (tx) => {
    const execution = await tx.feederExecution.findUnique({
      where: { id: input.executionId },
      include: {
        activity: true,
        feedItem: true,
        device: { select: { id: true, deviceCode: true } },
      },
    });
    if (!execution) throw new Error("EXECUTION_NOT_FOUND");
    if (execution.deviceId !== input.deviceId) throw new Error("DEVICE_MISMATCH");

    const target = execution.targetThrowCount;
    // An explicit UNKNOWN result must never be interpreted as zero usage,
    // even if buggy firmware includes a default numeric zero in the payload.
    const confirmed = input.status === "UNKNOWN" ? null : input.confirmedSuccessfulThrows;
    if (confirmed !== null && (!Number.isInteger(confirmed) || confirmed < 0 || confirmed > target)) {
      throw new Error("INVALID_CONFIRMED_THROWS");
    }

    let finalStatus = input.status;
    if (confirmed === null) {
      finalStatus = "UNKNOWN";
    } else if (confirmed === target) {
      finalStatus = "SUCCEEDED";
    } else if (confirmed > 0) {
      finalStatus = "PARTIAL";
    } else if (input.status === "SUCCEEDED" || input.status === "PARTIAL") {
      finalStatus = "UNKNOWN";
    } else {
      finalStatus = "FAILED";
    }

    const finalStatuses = ["SUCCEEDED", "PARTIAL", "FAILED", "UNKNOWN"] as const;
    if (finalStatuses.includes(execution.status as (typeof finalStatuses)[number])) {
      const sameExternalId = !input.externalExecutionId || !execution.externalExecutionId || execution.externalExecutionId === input.externalExecutionId;
      if (
        execution.status === finalStatus &&
        execution.confirmedSuccessfulThrows === confirmed &&
        sameExternalId
      ) {
        return { duplicate: true, status: execution.status as "SUCCEEDED" | "PARTIAL" | "FAILED" | "UNKNOWN", lowStockAlertUserIds: [], lowStockAlertEventId: null };
      }
      throw new Error("EXECUTION_ALREADY_FINALIZED");
    }

    const completedAt = new Date();
    let inventoryAlert: { userIds: string[]; eventId: string } | null = null;
    let inventoryError: string | null = null;

    if (confirmed !== null && confirmed > 0) {
      if (!execution.feedItem || !isGramInventoryUnit(execution.feedItem.unit) || execution.doseGramsPerThrow === null) {
        inventoryError = "Pemakaian pakan terkonfirmasi, tetapi satuan atau takaran barang tidak valid. Perlu rekonsiliasi persediaan.";
      } else {
        const consumedGrams = Number(execution.doseGramsPerThrow) * confirmed;
        const changed = await tx.inventoryItem.updateMany({
          where: {
            id: execution.feedItem.id,
            isActive: true,
            currentStock: { gte: consumedGrams },
          },
          data: { currentStock: { decrement: consumedGrams } },
        });

        if (changed.count !== 1) {
          inventoryError = `Pakan terkonfirmasi terpakai ${consumedGrams} ${execution.feedItem.unit}, tetapi stok tersimpan tidak mencukupi. Lakukan rekonsiliasi stok.`;
        } else {
          const itemAfter = await tx.inventoryItem.findUniqueOrThrow({
            where: { id: execution.feedItem.id },
            select: { id: true, name: true, unit: true, currentStock: true, minimumStock: true },
          });
          const balanceAfter = Number(itemAfter.currentStock);
          const balanceBefore = balanceAfter + consumedGrams;
          const movement = await tx.inventoryMovement.create({
            data: {
              itemId: itemAfter.id,
              activityId: execution.activityId,
              feederExecutionId: execution.id,
              direction: "OUT",
              source: "FEEDER",
              quantity: consumedGrams,
              unitSnapshot: itemAfter.unit,
              balanceBefore,
              balanceAfter,
              note: `Pemakaian otomatis Auto-Feeder ${execution.deviceNameSnapshot}: ${confirmed}/${target} lemparan berhasil dikonfirmasi.`,
              occurredAt: completedAt,
            },
            select: { id: true },
          });
          inventoryAlert = await createInventoryLowAlertOnCrossing(tx, {
            item: {
              id: itemAfter.id,
              name: itemAfter.name,
              unit: itemAfter.unit,
              minimumStock: Number(itemAfter.minimumStock),
            },
            beforeStock: balanceBefore,
            afterStock: balanceAfter,
            transitionId: movement.id,
            actorId: null,
          });
        }
      }
    }

    const deviceMessage = input.errorMessage?.trim() || null;
    const finalErrorMessage = inventoryError ?? deviceMessage ?? (
      finalStatus === "SUCCEEDED"
        ? null
        : finalStatus === "PARTIAL"
          ? `Auto-Feeder hanya mengonfirmasi ${confirmed ?? 0} dari ${target} lemparan.`
          : finalStatus === "UNKNOWN"
            ? "Hasil eksekusi Auto-Feeder belum dapat dikonfirmasi. Stok tidak dikurangi."
            : "Auto-Feeder gagal menjalankan perintah."
    );

    await tx.feederExecution.update({
      where: { id: execution.id },
      data: {
        status: finalStatus,
        confirmedSuccessfulThrows: confirmed,
        externalExecutionId: input.externalExecutionId,
        errorCode: inventoryError ? "INVENTORY_RECONCILIATION_REQUIRED" : input.errorCode,
        errorMessage: finalErrorMessage,
        responsePayload: input.responsePayload,
        completedAt,
      },
    });

    if (execution.activityId) {
      const nextActivityStatus = finalStatus === "SUCCEEDED" && !inventoryError ? "COMPLETED" : "TODO";
      await tx.operationalActivity.update({
        where: { id: execution.activityId },
        data: {
          status: nextActivityStatus,
          performedAt: execution.commandSentAt ?? execution.requestedAt,
          actionTaken: `Auto-Feeder menjalankan ${target} lemparan.`,
          result: finalStatus === "SUCCEEDED" && !inventoryError
            ? `Berhasil: ${confirmed}/${target} lemparan terkonfirmasi.`
            : finalErrorMessage,
          errorMessage: finalErrorMessage,
          completedAt: nextActivityStatus === "COMPLETED" ? completedAt : null,
        },
      });
      if (nextActivityStatus === "COMPLETED") {
        await tx.activityStatusHistory.create({
          data: {
            activityId: execution.activityId,
            fromStatus: "TODO",
            toStatus: "COMPLETED",
            note: `Auto-Feeder berhasil menyelesaikan ${confirmed}/${target} lemparan.`,
          },
        });
      }
    }

    return {
      duplicate: false,
      status: finalStatus,
      lowStockAlertUserIds: inventoryAlert?.userIds ?? [],
      lowStockAlertEventId: inventoryAlert?.eventId ?? null,
    };
  });

  if (result.lowStockAlertEventId && result.lowStockAlertUserIds.length) {
    try {
      await sendPushToUsers(result.lowStockAlertUserIds, {
        title: "SMART-POND - Stok Minimum",
        body: "Persediaan pakan Auto-Feeder telah mencapai atau berada di bawah batas minimum.",
        url: "/inventory",
        tag: `inventory-low-${result.lowStockAlertEventId}`,
      });
    } catch (error) {
      console.error("FEEDER_INVENTORY_LOW_PUSH_ERROR", error);
    }
  }

  return {
    duplicate: result.duplicate,
    status: result.status,
    lowStockAlertUserIds: result.lowStockAlertUserIds,
    lowStockAlertEventId: result.lowStockAlertEventId,
  };
}

export async function syncFeederCommandResult(
  deviceCode: string,
  executionId: string,
  status: string,
  result: Record<string, unknown>,
): Promise<void> {
  await writeFeederCommandResult(deviceCode, executionId, {
    status,
    result,
    completedAt: Date.now(),
  });
}
