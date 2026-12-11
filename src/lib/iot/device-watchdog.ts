import { prisma } from "@/lib/prisma";
import {
  IOT_HEARTBEAT_INTERVAL_MS,
  IOT_HEARTBEAT_TIMEOUT_MS,
  IOT_WATCHDOG_INTERVAL_MS,
  isDevicePresenceOnline,
  markDeviceOfflineIfStale,
  readDevicePresence,
} from "@/lib/iot/firebase-admin";
import { sendPushToUsers } from "@/lib/web-push";
import { createPengelolaBroadcastRecipients } from "@/lib/reminder-notifications";

export async function runDeviceWatchdog() {
  const now = Date.now();
  const devices = await prisma.device.findMany({
    where: {
      isActive: true,
      pondId: { not: null },
    },
    select: {
      id: true,
      name: true,
      deviceCode: true,
      pondId: true,
      isOnline: true,
      pond: { select: { name: true } },
    },
  });

  let markedOffline = 0;
  let stillOnline = 0;
  let notificationsSent = 0;
  let notificationsFailed = 0;
  let checkErrors = 0;

  for (const device of devices) {
    // Firebase RTDB is the source of truth for live connectivity. A temporary
    // Firebase error must not mark a device offline; continue checking the
    // remaining devices and retry this one on the next watchdog tick.
    let presence;
    try {
      presence = await readDevicePresence(device.deviceCode);
    } catch (error) {
      checkErrors++;
      console.error("IOT_WATCHDOG_PRESENCE_READ_ERROR", { deviceCode: device.deviceCode, error });
      continue;
    }
    const fresh = isDevicePresenceOnline(presence, now);

    if (fresh) {
      if (!device.isOnline) {
        await prisma.device.updateMany({
          where: { id: device.id, isOnline: false },
          data: { isOnline: true, lastSeenAt: new Date(presence.lastSeenAt) },
        });
      }
      stillOnline++;
      continue;
    }

    const wasOnline = presence.status || device.isOnline;
    if (!wasOnline) continue;

    // Atomic RTDB transaction prevents two watchdog instances from sending
    // duplicate offline alerts for the same heartbeat timeout. It also checks
    // the timestamp again so a heartbeat arriving during this check wins.
    const transition = await markDeviceOfflineIfStale(device.deviceCode, now);
    if (transition.status && !transition.marked) {
      // A fresh heartbeat arrived while the transaction was being evaluated.
      await prisma.device.updateMany({
        where: { id: device.id, isOnline: false },
        data: {
          isOnline: true,
          lastSeenAt: new Date(transition.lastSeenAt),
        },
      });
      stillOnline++;
      continue;
    }

    await prisma.device.updateMany({
      where: { id: device.id, isOnline: true },
      data: { isOnline: false },
    });

    markedOffline++;

    // A successful RTDB transition or a true SQL mirror represents one
    // online -> offline event. The SQL condition also repairs an inconsistent
    // mirror when RTDB already reports offline.
    const shouldNotify = transition.marked;
    if (!shouldNotify) continue;

    const title = "Perangkat IoT terputus";
    const body = `${device.name} (${device.deviceCode}) di ${device.pond?.name ?? "kolam"} tidak mengirim heartbeat. Periksa daya dan koneksi perangkat.`;
    const eventOccurredAt = new Date(now);
    // A device-offline transition is persisted in the same inbox/event model
    // used by the notifications page. The synthetic rule is only a category
    // label; triggerConditionSnapshot identifies this as a system alert.
    let userIds: string[] = [];
    let inboxPersisted = false;
    try {
      userIds = await prisma.$transaction(async (tx) => {
        let systemRule = await tx.reminderRule.findFirst({
          where: {
            name: title,
            triggerType: "DEVICE_METRIC",
            pondId: null,
            createdById: null,
          },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        });

        if (!systemRule) {
          systemRule = await tx.reminderRule.create({
            data: {
              name: title,
              triggerType: "DEVICE_METRIC",
              actionMode: "MANUAL",
              instruction: "Periksa daya dan koneksi perangkat IoT yang terputus.",
              // System-only label; it must never be evaluated as a user rule.
              isActive: false,
            },
            select: { id: true },
          });
        } else {
          await tx.reminderRule.update({
            where: { id: systemRule.id },
            data: { isActive: false },
          });
        }

        const eventKey = `DEVICE_OFFLINE:${device.id}:${transition.lastSeenAt || now}`;
        const event = await tx.reminderEvent.upsert({
          where: { eventKey },
          create: {
            eventKey,
            ruleId: systemRule.id,
            triggerType: "DEVICE_METRIC",
            pondId: device.pondId,
            maintenanceTaskSnapshot: `${device.name} (${device.deviceCode}) offline`,
            triggerConditionSnapshot: {
              kind: "DEVICE_OFFLINE",
              deviceId: device.id,
              deviceCode: device.deviceCode,
              deviceName: device.name,
              pondId: device.pondId,
              lastSeenAt: transition.lastSeenAt || null,
              offlineDetectedAt: now,
              offlineReason: "HEARTBEAT_TIMEOUT",
            },
            actionModeSnapshot: "MANUAL",
            instructionSnapshot: "Periksa daya dan koneksi perangkat, lalu pastikan perangkat mengirim heartbeat kembali.",
            reason: body,
            occurredAt: eventOccurredAt,
          },
          update: {},
          select: { id: true },
        });

        const createdRecipientIds = await createPengelolaBroadcastRecipients(tx, event.id);
        if (createdRecipientIds.length) return createdRecipientIds;
        const existingRecipients = await tx.reminderRecipient.findMany({
          where: { eventId: event.id },
          select: { userId: true },
        });
        return existingRecipients.map((recipient) => recipient.userId);
      });
      inboxPersisted = true;
    } catch (error) {
      console.error("IOT_DEVICE_OFFLINE_INBOX_CREATE_ERROR", {
        deviceCode: device.deviceCode,
        error,
      });
      // Do not send a push without a matching inbox row. This preserves the
      // user's selected "both" behavior as one consistent notification flow.
    }

    // Keep inbox and browser push consistent: only push after the database
    // event and its per-user inbox recipients have been committed.
    if (inboxPersisted && userIds.length) {
      try {
        const result = await sendPushToUsers(userIds, {
          title,
          body,
          url: device.pondId ? `/ponds/${device.pondId}` : "/ponds",
          tag: `device-offline-${device.id}`,
        });
        notificationsSent += result.sent;
        notificationsFailed += result.failed;
      } catch (error) {
        notificationsFailed += userIds.length;
        console.error("IOT_DEVICE_OFFLINE_PUSH_ERROR", {
          deviceCode: device.deviceCode,
          userIds,
          error,
        });
      }
    }
  }

  return {
    checked: devices.length,
    markedOffline,
    stillOnline,
    notificationsSent,
    notificationsFailed,
    checkErrors,
    executedAt: new Date(now).toISOString(),
    heartbeatIntervalMs: IOT_HEARTBEAT_INTERVAL_MS,
    timeoutMs: IOT_HEARTBEAT_TIMEOUT_MS,
  };
}

const globalForWatchdog = globalThis as typeof globalThis & {
  __smartPondDeviceWatchdog?: ReturnType<typeof setInterval>;
  __smartPondDeviceWatchdogBusy?: boolean;
};

export function startDeviceWatchdog() {
  if (globalForWatchdog.__smartPondDeviceWatchdog) return;

  const intervalMs = Math.max(30_000, IOT_WATCHDOG_INTERVAL_MS);

  const run = async () => {
    if (globalForWatchdog.__smartPondDeviceWatchdogBusy) return;

    globalForWatchdog.__smartPondDeviceWatchdogBusy = true;
    try {
      await runDeviceWatchdog();
    } catch (error) {
      console.error("SMART_POND_DEVICE_WATCHDOG_ERROR", error);
    } finally {
      globalForWatchdog.__smartPondDeviceWatchdogBusy = false;
    }
  };

  void run();
  globalForWatchdog.__smartPondDeviceWatchdog = setInterval(
    () => void run(),
    intervalMs
  );
}
