import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getFirebaseDatabase,
  isDevicePresenceOnline,
  readDevicePresence,
  writeFeederCommand,
  writeFeederCommandResult,
} from "@/lib/iot/firebase-admin";
import {
  FEEDER_TELEMETRY_MAX_AGE_MS
} from "@/lib/iot/config";
import { readLatestFeederMetric } from "@/lib/iot/feeder-metrics";

export { FEEDER_TELEMETRY_MAX_AGE_MS } from "@/lib/iot/config";
export const FEEDER_MIN_REMAINING_PERCENT = 10;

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
    include: { feederDevice: true, assignedTo: { select: { id: true } } },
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
    where: { reminderEventId: input.eventId }, select: { id: true },
  });
  const pond = rule.pondId
    ? await tx.pond.findFirst({ where: { id: rule.pondId, deletedAt: null }, select: { id: true, name: true, isActive: true } })
    : null;
  const device = rule.feederDevice;

  let createdById = rule.createdById ?? rule.assignedToId ?? null;
  if (createdById) {
    const creator = await tx.user.findFirst({ where: { id: createdById, isActive: true }, select: { id: true } });
    if (!creator) createdById = null;
  }
  if (!createdById) {
    const fallbackUser = await tx.user.findFirst({
      where: { isActive: true, role: { in: ["ADMIN", "PENGELOLA"] } },
      orderBy: { createdAt: "asc" }, select: { id: true },
    });
    createdById = fallbackUser?.id ?? null;
  }
  if (!pond || !createdById) {
    return { executionId: null, activityId: null, ready: false, error: !pond ? "Kolam untuk Auto-Feeder tidak tersedia." : "Tidak ada akun aktif untuk mencatat aktivitas otomatis." };
  }

  let failureCode: string | null = null;
  let failureMessage: string | null = null;

  if (!pond.isActive) {
    failureCode = "POND_INACTIVE";
    failureMessage = "Kolam tidak aktif. Auto-Feeder tidak dijalankan.";
  } else if (!device || device.type !== "FEEDER" || device.pondId !== pond.id || !device.isActive) {
    failureCode = "FEEDER_UNAVAILABLE";
    failureMessage = "Perangkat Auto-Feeder tidak ditemukan, tidak aktif, atau tidak terhubung ke kolam ini.";
  } else {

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
        note: failureMessage ??
          "Menunggu perintah throw dan konfirmasi perangkat.", changedById: createdById,
      },
    });
  }
  if (!device) {
    return { executionId: null, activityId: activity.id, ready: false, error: failureMessage ?? "Perangkat feeder tidak tersedia." };
  }

  const execution = await tx.feederExecution.create({
    data: {
      reminderEventId: input.eventId,
      activityId: activity.id,
      pondId: pond.id,
      deviceId: device.id,
      deviceCodeSnapshot: device.deviceCode,
      deviceNameSnapshot: device.name,
      idempotencyKey: `FEEDER:${input.eventId}`,
      status: failureCode ? "FAILED" : "PENDING",
      errorCode: failureCode,
      errorMessage: failureMessage,
      requestPayload: {
        command: "THROW",
      },
    },
    select: { id: true, status: true },
  });
  await tx.feederExecution.update({
    where: { id: execution.id },
    data: {
      requestPayload: {
        command: "THROW",
        executionId: execution.id,
        idempotencyKey: `FEEDER:${input.eventId}`,
      },
    },
  });

  return { executionId: execution.id, activityId: activity.id, ready: execution.status === "PENDING", error: failureMessage ?? undefined };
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

const globalForFeederDispatcher = globalThis as typeof globalThis & {
  __smartPondFeederDispatcherBusy?: boolean;
};

/** Dispatches committed PENDING executions to the Firebase RTDB command queue. */
export async function dispatchPendingFeederExecutions(limit = 100): Promise<{
  checked: number;
  sent: number;
  failed: number;
  waiting: number;
}> {
  // Avoid duplicate work when telemetry, reminders, and scheduler invoke the
  // dispatcher concurrently inside the same Node.js process.
  if (globalForFeederDispatcher.__smartPondFeederDispatcherBusy) {
    return { checked: 0, sent: 0, failed: 0, waiting: 0 };
  }

  globalForFeederDispatcher.__smartPondFeederDispatcherBusy = true;

  try {
    const executions = await prisma.feederExecution.findMany({
      where: { status: { in: ["PENDING", "SENT"] } },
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

    for (const execution of executions) {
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

      if (execution.status === "SENT") {
        const commandSentAtMs = execution.commandSentAt?.getTime() ?? 0;
        if (!commandSentAtMs || Date.now() - commandSentAtMs < 120_000) continue;

        try {
          const commandRef = getFirebaseDatabase()
            .ref(`devices/${execution.device.deviceCode}/commands/${execution.id}`);
          const snapshot = await commandRef.get();
          if (snapshot.exists()) continue;

          const updated = await prisma.feederExecution.updateMany({
            where: { id: execution.id, status: "SENT" },
            data: { status: "PENDING", commandSentAt: null, errorCode: null, errorMessage: null },
          });
          if (updated.count !== 1) continue;
        } catch (error) {
          waiting++;
          console.error("FEEDER_COMMAND_REQUEUE_CHECK_ERROR", {
            executionId: execution.id,
            error,
          });
          continue;
        }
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

      const now = Date.now();
      const hopper = await readLatestFeederMetric([{
        id: execution.device.id,
        name: execution.device.name,
        deviceCode: execution.device.deviceCode,
      }], now);

      if (!hopper) {
        await failExecution(execution.id, "HOPPER_DATA_MISSING", "Data hopper belum tersedia. Perintah feeder tidak dikirim.");
        failed++;
        continue;
      }

      const hopperMeasuredAt = new Date(hopper.measuredAt).getTime();
      if (
        !Number.isFinite(hopperMeasuredAt) ||
        now - hopperMeasuredAt > FEEDER_TELEMETRY_MAX_AGE_MS ||
        hopperMeasuredAt > now + 60_000
      ) {
        await failExecution(execution.id, "HOPPER_DATA_STALE", "Data hopper sudah tidak segar. Perintah feeder tidak dikirim.");
        failed++;
        continue;
      }

      if (hopper.value <= FEEDER_MIN_REMAINING_PERCENT) {
        await failExecution(execution.id, "HOPPER_FEED_LOW", "Sisa pakan hopper 10% atau kurang. Perintah feeder tidak dikirim.");
        failed++;
        continue;
      }

      // One reminder event represents one motor throw. No feed-item or dose
      // information is sent to the device and no inventory mutation is made.
      const command = {
        executionId: execution.id,
        idempotencyKey: execution.idempotencyKey,
        command: "THROW" as const,
        issuedAt: Date.now(),
        status: "PENDING" as const,
      };

      try {
        await writeFeederCommand(
          execution.device.deviceCode,
          command
        );

        const updated = await prisma.feederExecution.updateMany({
          where: {
            id: execution.id,
            status: "PENDING",
          },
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
        // Keep PENDING so the next scheduler tick can retry.
        waiting++;
        console.error("FEEDER_COMMAND_DISPATCH_ERROR", {
          executionId: execution.id,
          error,
        });
      }

    }

    return { checked: executions.length, sent, failed, waiting };
  } finally {
    globalForFeederDispatcher.__smartPondFeederDispatcherBusy = false;
  }
}

export async function claimFeederCommands(
  deviceCode: string,
  leaseMs = 60_000,
): Promise<Record<string, unknown>[]> {
  const ref = getFirebaseDatabase().ref(`devices/${deviceCode}/commands`);
  // Query only unclaimed commands. The Firebase rules include an index on
  // status, so completed command history is not downloaded on every poll.
  const snapshot = await ref.orderByChild("status").equalTo("PENDING").get();
  const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
  if (!raw) return [];

  const now = Date.now();
  const claimed: Record<string, unknown>[] = [];
  for (const [executionId, command] of Object.entries(raw)) {
    if (!command || command.command !== "THROW") continue;
    const leaseUntil = Number(command.leaseUntil ?? 0);
    if (leaseUntil > now) continue;

    const result = await ref.child(executionId).transaction((current) => {
      // Re-check the status and lease atomically: another poller may have
      // claimed this command after the indexed query returned.
      if (!current || typeof current !== "object") return current;
      const currentStatus = String(current.status ?? "PENDING");
      const currentLeaseUntil = Number(current.leaseUntil ?? 0);
      if (currentStatus !== "PENDING" || currentLeaseUntil > now) return;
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
  externalExecutionId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  responsePayload: Prisma.InputJsonValue;
}): Promise<{ duplicate: boolean; status: "SUCCEEDED" | "PARTIAL" | "FAILED" | "UNKNOWN" }> {
  return prisma.$transaction(async (tx) => {
    const execution = await tx.feederExecution.findUnique({
      where: { id: input.executionId },
      include: { activity: true, device: { select: { id: true, deviceCode: true } } },
    });
    if (!execution) throw new Error("EXECUTION_NOT_FOUND");
    if (execution.deviceId !== input.deviceId) throw new Error("DEVICE_MISMATCH");

    const finalStatuses = ["SUCCEEDED", "PARTIAL", "FAILED", "UNKNOWN"] as const;
    if (finalStatuses.includes(execution.status as (typeof finalStatuses)[number])) {
      const sameExternalId = !input.externalExecutionId || !execution.externalExecutionId || execution.externalExecutionId === input.externalExecutionId;
      if (execution.status === input.status && sameExternalId) {
        return { duplicate: true, status: execution.status as (typeof finalStatuses)[number] };
      }
      throw new Error("EXECUTION_ALREADY_FINALIZED");
    }

    const completedAt = new Date();
    const errorMessage = input.errorMessage?.trim() || (
      input.status === "SUCCEEDED" ? null :
        input.status === "PARTIAL" ? "Perangkat melaporkan eksekusi throw tidak sepenuhnya berhasil." :
          input.status === "UNKNOWN" ? "Hasil eksekusi throw belum dapat dikonfirmasi." :
            "Auto-Feeder gagal menjalankan perintah throw."
    );

    await tx.feederExecution.update({
      where: { id: execution.id },
      data: {
        status: input.status,
        externalExecutionId: input.externalExecutionId,
        errorCode: input.errorCode,
        errorMessage,
        responsePayload: input.responsePayload,
        completedAt,
      },
    });

    if (execution.activityId) {
      const completed = input.status === "SUCCEEDED";
      await tx.operationalActivity.update({
        where: { id: execution.activityId },
        data: {
          status: completed ? "COMPLETED" : "TODO",
          performedAt: execution.commandSentAt ?? execution.requestedAt,
          actionTaken: "Instruksi throw dikirim ke motor Auto-Feeder.",
          result: completed ? "Perangkat mengonfirmasi perintah throw berhasil dijalankan." : errorMessage,
          errorMessage,
          completedAt: completed ? completedAt : null,
        },
      });
      if (completed) {
        await tx.activityStatusHistory.create({
          data: {
            activityId: execution.activityId,
            fromStatus: "TODO",
            toStatus: "COMPLETED",
            note: "Perangkat mengonfirmasi perintah throw berhasil dijalankan.",
          },
        });
      }
    }

    return { duplicate: false, status: input.status };
  });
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
