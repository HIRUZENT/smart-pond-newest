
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

// =====================================================
// HELPER: HITUNG JADWAL BERIKUTNYA
// =====================================================

function calculateNextRunAt(
  scheduledAt: Date,
  repeatIntervalMinutes: number | null,
  now: Date
): Date | null {
  if (
    !repeatIntervalMinutes ||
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
    scheduledAt.getTime() + steps * interval
  );
}

// =====================================================
// HELPER: FORMAT TANGGAL
// =====================================================

function formatScheduleDate(
  date: Date,
  timezone: string | null
): string {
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

// =====================================================
// CRON: PROCESS MAINTENANCE REMINDERS
// =====================================================

export async function GET(request: NextRequest) {
  // ---------------------------------------------------
  // 1. VALIDASI CRON SECRET
  // ---------------------------------------------------

  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return apiError(
      "CRON_SECRET belum dikonfigurasi.",
      500
    );
  }

  if (
    request.headers.get("authorization") !==
    `Bearer ${cronSecret}`
  ) {
    return apiError(
      "Akses scheduler tidak diizinkan.",
      401
    );
  }

  try {
    const now = new Date();

    // -------------------------------------------------
    // 2. AMBIL PENGINGAT YANG SUDAH JATUH TEMPO
    // -------------------------------------------------

    const dueRules = await prisma.reminderRule.findMany({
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
        assignedTo: {
          select: {
            name: true,
          },
        },

        pond: {
          select: {
            name: true,
          },
        },
      },
    });

    let processed = 0;
    let sent = 0;
    let failed = 0;
    let withoutRecipient = 0;

    // -------------------------------------------------
    // 3. PROSES SETIAP PENGINGAT
    // -------------------------------------------------

    for (const rule of dueRules) {
      if (!rule.nextRunAt) continue;

      const scheduledAt = rule.nextRunAt;

      const nextRunAt = calculateNextRunAt(
        scheduledAt,
        rule.repeatIntervalMinutes,
        now
      );

      // ------------------------------------------------
      // 4. TRANSAKSI DATABASE
      // ------------------------------------------------

      const transactionResult = await prisma.$transaction(
        async (tx) => {

          // Atomic claim untuk mencegah scheduler
          // memproses jadwal yang sama dua kali.

          const claimed = await tx.reminderRule.updateMany({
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

          // ----------------------------------------------
          // 5. BUAT EVENT KEY UNIK
          // ----------------------------------------------

          const eventKey =
            `MAINTENANCE_SCHEDULE:${rule.id}:${scheduledAt.toISOString()}`;

          // ----------------------------------------------
          // 6. SUSUN INFORMASI PENGINGAT
          // ----------------------------------------------

          const task =
            rule.maintenanceTask?.trim() ||
            rule.name;

          const pondName = rule.pond?.name
            ? ` pada kolam ${rule.pond.name}`
            : "";

          const formattedDate = formatScheduleDate(
            scheduledAt,
            rule.scheduleTimezone
          );

          const reason =
            `Jadwal pemeliharaan "${task}"${pondName} ` +
            `telah tiba pada ${formattedDate}.`;

          // ----------------------------------------------
          // 7. BUAT REMINDER EVENT
          // ----------------------------------------------

          const event = await tx.reminderEvent.upsert({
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

              reason,

              occurredAt: scheduledAt,
            },

            update: {},
          });

          // ----------------------------------------------
          // 8. TENTUKAN PENERIMA NOTIFIKASI
          // ----------------------------------------------

          const recipientIds =
            await createReminderRecipients(
              tx,
              event.id,
              {
                assignedToId: rule.assignedToId,
                createdById: rule.createdById,
              }
            );

          return {
            eventId: event.id,
            reason: event.reason,
            recipientIds,
          };
        }
      );

      // Jadwal sudah diproses scheduler lain.
      if (!transactionResult) {
        continue;
      }

      processed++;

      // -------------------------------------------------
      // 9. PERIKSA PENERIMA
      // -------------------------------------------------

      if (!transactionResult.recipientIds.length) {
        withoutRecipient++;
        continue;
      }

      // -------------------------------------------------
      // 10. KIRIM WEB PUSH
      // -------------------------------------------------

      const payload: WebPushPayload = {
        title: "SMART-POND - Pengingat Pemeliharaan",

        body: transactionResult.reason.slice(0, 180),

        url: "/notifications",

        tag: `reminder-${transactionResult.eventId}`,
      };

      try {
        const pushResult = await sendPushToUsers(
          transactionResult.recipientIds,
          payload
        );

        sent += pushResult.sent;
        failed += pushResult.failed;

      } catch (error) {
        console.error(
          "MAINTENANCE_REMINDER_PUSH_ERROR:",
          {
            eventId: transactionResult.eventId,
            error,
          }
        );

        failed++;
      }
    }

    // -------------------------------------------------
    // 11. RESPONSE
    // -------------------------------------------------

    return NextResponse.json({
      success: true,

      message: "Scheduler pengingat berhasil dijalankan.",

      summary: {
        checked: dueRules.length,
        processed,
        sent,
        failed,
        withoutRecipient,
      },
    });

  } catch (error) {
    console.error(
      "MAINTENANCE_REMINDER_SCHEDULER_ERROR:",
      error
    );

    return apiError(
      "Gagal menjalankan scheduler pengingat.",
      500
    );
  }
}
