import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-response";

import {
  createReminderRecipients,
} from "@/lib/reminder-notifications";

import {
  sendPushToUsers,
  type WebPushPayload,
} from "@/lib/web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ================================================
// 1. HITUNG JADWAL BERIKUTNYA
// ================================================

function calculateNextRunAt(
  scheduledAt: Date,
  repeatIntervalMinutes: number | null,
  now: Date
): Date | null {
  if (
    repeatIntervalMinutes === null ||
    !Number.isInteger(repeatIntervalMinutes) ||
    repeatIntervalMinutes <= 0
  ) {
    return null;
  }

  const interval =
    repeatIntervalMinutes * 60 * 1000;

  const elapsed =
    now.getTime() - scheduledAt.getTime();

  const steps =
    Math.floor(elapsed / interval) + 1;

  return new Date(
    scheduledAt.getTime() +
      steps * interval
  );
}

// ================================================
// 2. FORMAT TANGGAL
// ================================================

function formatScheduleDate(
  date: Date,
  timezone: string | null
): string {
  const timeZone =
    timezone || "Asia/Jakarta";

  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }).format(date);
  }
}

// ================================================
// 3. CRON SCHEDULER
// ================================================

export async function GET(
  request: NextRequest
) {
  // ==============================================
  // VALIDASI CRON SECRET
  // ==============================================

  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return apiError(
      "CRON_SECRET belum dikonfigurasi.",
      500
    );
  }

  const authorization =
    request.headers.get("authorization");

  if (
    authorization !== `Bearer ${cronSecret}`
  ) {
    return apiError(
      "Akses scheduler tidak diizinkan.",
      401
    );
  }

  try {
    const now = new Date();

    // ============================================
    // AMBIL JADWAL YANG SUDAH JATUH TEMPO
    // ============================================

    const dueRules =
      await prisma.reminderRule.findMany({
        where: {
          isActive: true,

          triggerType: "MAINTENANCE_SCHEDULE",

          nextRunAt: {
            lte: now,
          },
        },

        orderBy: {
          nextRunAt: "asc",
        },

        take: 100,

        include: {
          assignedTo: { select: { id: true, name: true } },
          pond: { select: { id: true, name: true } },
          feederDevice: { select: { id: true, name: true, deviceCode: true, feederDoseGramsPerThrow: true, type: true, isActive: true } },
          feedItem: { select: { id: true, name: true, unit: true, currentStock: true } },
        },
      });

    let processed = 0;
    let sent = 0;
    let failed = 0;
    let withoutRecipient = 0;
    let skipped = 0;

    // ============================================
    // PROSES SETIAP JADWAL
    // ============================================

    for (const rule of dueRules) {
      if (!rule.nextRunAt) {
        skipped++;
        continue;
      }

      // Auto-Feeder schedules are saved by IF-3 but not dispatched in this
      // application-integration phase. Firebase transport, device auth, and
      // execution callbacks will be implemented in the IoT phase.
      if (rule.actionMode === "AUTOMATIC") {
        skipped++;
        continue;
      }

      const scheduledAt = rule.nextRunAt;

      const nextRunAt = calculateNextRunAt(
        scheduledAt,
        rule.repeatIntervalMinutes,
        now
      );

      // ==========================================
      // TRANSAKSI DATABASE
      // ==========================================

      const transactionResult =
        await prisma.$transaction(
          async (tx) => {
            // Atomic claim.
            // Mencegah dua scheduler memproses
            // jadwal yang sama secara bersamaan.

            const claimed =
              await tx.reminderRule.updateMany({
                where: {
                  id: rule.id,

                  isActive: true,

                  triggerType: "MAINTENANCE_SCHEDULE",

                  nextRunAt: scheduledAt,

                  updatedAt: rule.updatedAt,
                },

                data: {
                  nextRunAt,

                  lastTriggeredAt: now,
                },
              });

            if (claimed.count !== 1) {
              return null;
            }

            // ====================================
            // EVENT KEY
            // ====================================

            const eventKey =
              `MAINTENANCE_SCHEDULE:${rule.id}:${scheduledAt.toISOString()}`;

            // ====================================
            // INFORMASI PENGINGAT
            // ====================================

            const task =
              rule.maintenanceTask?.trim() ||
              rule.name;

            const pondName =
              rule.pond?.name
                ? ` pada kolam ${rule.pond.name}`
                : "";

            const formattedDate =
              formatScheduleDate(
                scheduledAt,
                rule.scheduleTimezone
              );

            const reason =
              `Jadwal pemeliharaan "${task}"` +
              `${pondName} telah tiba pada ${formattedDate}.`;

            // ====================================
            // BUAT EVENT
            // ====================================

            const event =
              await tx.reminderEvent.upsert({
                where: {
                  eventKey,
                },

                create: {
                  eventKey,

                  ruleId: rule.id,

                  triggerType: "MAINTENANCE_SCHEDULE",

                  pondId: rule.pondId,

                  maintenanceTaskSnapshot: task,

                  actionModeSnapshot: rule.actionMode,

                  instructionSnapshot: rule.instruction,

                  assignedToNameSnapshot:
                    rule.assignedTo?.name ?? null,

                  feederDeviceIdSnapshot: rule.feederDevice?.id ?? null,
                  feederDeviceCodeSnapshot: rule.feederDevice?.deviceCode ?? null,
                  feederDeviceNameSnapshot: rule.feederDevice?.name ?? null,
                  feedItemIdSnapshot: rule.feedItem?.id ?? null,
                  feedItemNameSnapshot: rule.feedItem?.name ?? null,
                  feedItemUnitSnapshot: rule.feedItem?.unit ?? null,
                  throwCountSnapshot: rule.throwCount,
                  doseGramsSnapshot: rule.feederDevice?.feederDoseGramsPerThrow ?? null,

                  reason,

                  occurredAt: scheduledAt,
                },

                update: {},
              });

            // ====================================
            // BUAT PENERIMA
            // ====================================

            const recipientIds = await createReminderRecipients(tx, event.id, {
              assignedToId: rule.assignedToId,
              createdById: rule.createdById,
            });

            return { eventId: event.id, reason: event.reason, recipientIds };
          }
        );

      // Jadwal sudah diklaim scheduler lain.
      if (!transactionResult) {
        skipped++;
        continue;
      }

      processed++;

      // ==========================================
      // PERIKSA PENERIMA
      // ==========================================

      if (transactionResult.recipientIds.length === 0) {
        withoutRecipient++;
        continue;
      }

      // ==========================================
      // KIRIM WEB PUSH
      // ==========================================

      const payload: WebPushPayload = {
        title:
          "SMART-POND - Pengingat Pemeliharaan",

        body:
          transactionResult.reason.slice(0, 180),

        url: `/activities/new?reminderEventId=${encodeURIComponent(transactionResult.eventId)}`,

        tag:
          `reminder-${transactionResult.eventId}`,
      };

      try {
        const pushResult =
          await sendPushToUsers(
            transactionResult.recipientIds,
            payload
          );

        sent += pushResult.sent;
        failed += pushResult.failed;

        console.log(
          "MAINTENANCE_REMINDER_PUSH_RESULT",
          {
            eventId: transactionResult.eventId,
            pushResult,
          }
        );
      } catch (error) {
        failed +=
          transactionResult.recipientIds.length;

        console.error(
          "MAINTENANCE_REMINDER_PUSH_ERROR",
          {
            eventId: transactionResult.eventId,
            error,
          }
        );
      }
    }

    // ============================================
    // RESPONSE
    // ============================================

    return NextResponse.json({
      success: true,

      message:
        "Scheduler pengingat berhasil dijalankan.",

      summary: {
        checked: dueRules.length,

        processed,

        sent,

        failed,

        withoutRecipient,

        skipped,
      },

      executedAt: now.toISOString(),
    });
  } catch (error) {
    console.error(
      "MAINTENANCE_REMINDER_SCHEDULER_ERROR",
      error
    );

    return apiError("Gagal menjalankan scheduler pengingat.", 500);
  }
}