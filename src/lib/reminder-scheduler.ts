import { prisma } from "@/lib/prisma";
import { evaluateTimeBasedReminderRules } from "@/lib/reminder-condition-evaluator";
import { createReminderRecipients } from "@/lib/reminder-notifications";
import { createAutomaticFeederExecution, dispatchPendingFeederExecutions } from "@/lib/iot/feeder-executions";
import { sendPushToUsers, type WebPushPayload } from "@/lib/web-push";

function calculateNextRunAt(
  scheduledAt: Date,
  repeatIntervalMinutes: number | null,
  now: Date,
): Date | null {
  if (repeatIntervalMinutes === null || !Number.isInteger(repeatIntervalMinutes) || repeatIntervalMinutes <= 0) return null;
  const intervalMs = repeatIntervalMinutes * 60_000;
  const elapsed = now.getTime() - scheduledAt.getTime();
  const steps = Math.max(1, Math.floor(elapsed / intervalMs) + 1);
  return new Date(scheduledAt.getTime() + steps * intervalMs);
}

function formatScheduleDate(date: Date, timezone: string | null): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: timezone || "Asia/Jakarta",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }).format(date);
  }
}

async function sendPushJobs(
  jobs: Array<{ userIds: string[]; payload: WebPushPayload }>,
): Promise<{ sent: number; failed: number; jobs: number }> {
  let sent = 0;
  let failed = 0;
  let attempted = 0;
  for (const job of jobs) {
    if (!job.userIds.length) continue;
    attempted++;
    try {
      const result = await sendPushToUsers(job.userIds, job.payload);
      sent += result.sent;
      failed += result.failed;
    } catch (error) {
      failed += job.userIds.length;
      console.error("REMINDER_SCHEDULER_PUSH_ERROR", error);
    }
  }
  return { sent, failed, jobs: attempted };
}

/**
 * Runs both clock-based rules and due maintenance schedules. Safe to invoke
 * from an external cron or the in-process timer: schedule claims are atomic
 * and event keys are unique.
 */
export async function runReminderScheduler(now = new Date()) {
  const clockJobs = await prisma.$transaction((tx) => evaluateTimeBasedReminderRules(tx, now));
  const clockPush = await sendPushJobs(clockJobs);

  const dueRules = await prisma.reminderRule.findMany({
    where: {
      isActive: true,
      triggerType: "MAINTENANCE_SCHEDULE",
      nextRunAt: { lte: now },
    },
    orderBy: { nextRunAt: "asc" },
    take: 100,
    include: {
      assignedTo: { select: { id: true, name: true } },
      pond: { select: { id: true, name: true } },
      feederDevice: { select: { id: true, name: true, deviceCode: true, type: true, isActive: true } },
    },
  });

  let processed = 0;
  let skipped = 0;
  let withoutRecipient = 0;
  const schedulePushJobs: Array<{ userIds: string[]; payload: WebPushPayload }> = [];

  for (const rule of dueRules) {
    if (!rule.nextRunAt) {
      skipped++;
      continue;
    }

    const scheduledAt = rule.nextRunAt;
    const nextRunAt = calculateNextRunAt(scheduledAt, rule.repeatIntervalMinutes, now);

    const transactionResult = await prisma.$transaction(async (tx) => {
      const claimed = await tx.reminderRule.updateMany({
        where: {
          id: rule.id,
          isActive: true,
          triggerType: "MAINTENANCE_SCHEDULE",
          nextRunAt: scheduledAt,
          updatedAt: rule.updatedAt,
        },
        data: { nextRunAt, lastTriggeredAt: now },
      });
      if (claimed.count !== 1) return null;

      const eventKey = `MAINTENANCE_SCHEDULE:${rule.id}:${scheduledAt.toISOString()}`;
      const task = rule.maintenanceTask?.trim() || rule.name;
      const pondLabel = rule.pond?.name ? ` pada kolam ${rule.pond.name}` : "";
      const reason = `Jadwal pemeliharaan "${task}"${pondLabel} telah tiba pada ${formatScheduleDate(scheduledAt, rule.scheduleTimezone)}.`;

      const event = await tx.reminderEvent.upsert({
        where: { eventKey },
        create: {
          eventKey,
          ruleId: rule.id,
          triggerType: "MAINTENANCE_SCHEDULE",
          pondId: rule.pondId,
          maintenanceTaskSnapshot: task,
          actionModeSnapshot: rule.actionMode,
          instructionSnapshot: rule.instruction,
          assignedToNameSnapshot: rule.assignedTo?.name ?? null,
          feederDeviceIdSnapshot: rule.feederDevice?.id ?? null,
          feederDeviceCodeSnapshot: rule.feederDevice?.deviceCode ?? null,
          feederDeviceNameSnapshot: rule.feederDevice?.name ?? null,
          reason,
          occurredAt: scheduledAt,
        },
        update: {},
      });

      const recipientIds = await createReminderRecipients(tx, event.id, rule.id, {
        assignedToId: rule.assignedToId,
        createdById: rule.createdById,
        actionMode: rule.actionMode,
      });

      const automaticExecution = await createAutomaticFeederExecution(tx, {
        eventId: event.id,
        ruleId: rule.id,
        occurredAt: scheduledAt,
        reason: event.reason,
      });

      return {
        eventId: event.id,
        reason: event.reason,
        recipientIds,
        activityId: automaticExecution.activityId,
      };
    });

    if (!transactionResult) {
      skipped++;
      continue;
    }

    processed++;
    if (!transactionResult.recipientIds.length) {
      withoutRecipient++;
      continue;
    }

    schedulePushJobs.push({
      userIds: transactionResult.recipientIds,
      payload: {
        title: "Pengingat Pemeliharaan",
        body: transactionResult.reason.slice(0, 180),
        url: transactionResult.activityId
          ? `/activities/new?activityId=${encodeURIComponent(transactionResult.activityId)}`
          : `/activities/new?reminderEventId=${encodeURIComponent(transactionResult.eventId)}`,
        tag: `reminder-${transactionResult.eventId}`,
      },
    });
  }

  const schedulePush = await sendPushJobs(schedulePushJobs);
  const feederDispatch = await dispatchPendingFeederExecutions().catch((error) => {
    console.error("REMINDER_SCHEDULER_FEEDER_DISPATCH_ERROR", error);
    return { checked: 0, sent: 0, failed: 0, waiting: 0 };
  });

  return {
    checked: dueRules.length,
    clockRulesTriggered: clockJobs.length,
    clockPushJobs: clockPush.jobs,
    processed,
    sent: clockPush.sent + schedulePush.sent,
    failed: clockPush.failed + schedulePush.failed,
    withoutRecipient,
    skipped,
    feederDispatch,
    executedAt: now.toISOString(),
  };
}

const globalForReminderScheduler = globalThis as typeof globalThis & {
  __smartPondReminderScheduler?: ReturnType<typeof setInterval>;
  __smartPondReminderSchedulerBusy?: boolean;
};
const DEFAULT_REMINDER_SCHEDULER_INTERVAL_MS = 60_000;
const MAX_REMINDER_SCHEDULER_INTERVAL_MS = 120_000;
export function startReminderScheduler(
  intervalMs = Number(
    process.env.REMINDER_SCHEDULER_INTERVAL_MS ??
    DEFAULT_REMINDER_SCHEDULER_INTERVAL_MS
  )
) {
  if (globalForReminderScheduler.__smartPondReminderScheduler) return;

  const configuredInterval =
    Number.isFinite(intervalMs) && intervalMs >= 15_000
      ? intervalMs
      : DEFAULT_REMINDER_SCHEDULER_INTERVAL_MS;

  const requestedMax = Number(
    process.env.REMINDER_SCHEDULER_MAX_INTERVAL_MS ??
    MAX_REMINDER_SCHEDULER_INTERVAL_MS
  );

  const maxInterval =
    Number.isFinite(requestedMax) && requestedMax >= 15_000
      ? Math.min(
          requestedMax,
          MAX_REMINDER_SCHEDULER_INTERVAL_MS
        )
      : MAX_REMINDER_SCHEDULER_INTERVAL_MS;

  const safeInterval = Math.min(
    configuredInterval,
    maxInterval
  );

  const run = async () => {
    if (globalForReminderScheduler.__smartPondReminderSchedulerBusy) return;

    globalForReminderScheduler.__smartPondReminderSchedulerBusy = true;

    try {
      await runReminderScheduler();
    } catch (error) {
      console.error(
        "SMART_POND_REMINDER_SCHEDULER_ERROR",
        error
      );
    } finally {
      globalForReminderScheduler.__smartPondReminderSchedulerBusy = false;
    }
  };

  void run();

  globalForReminderScheduler.__smartPondReminderScheduler =
    setInterval(() => void run(), safeInterval);
}