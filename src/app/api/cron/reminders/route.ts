import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-response";
import { runReminderScheduler } from "@/lib/reminder-scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return apiError("CRON_SECRET belum dikonfigurasi.", 500);
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return apiError("Akses scheduler tidak diizinkan.", 401);
  }

  try {
    const summary = await runReminderScheduler();
    return NextResponse.json({
      success: true,
      message: "Scheduler pengingat berhasil dijalankan.",
      summary,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("REMINDER_SCHEDULER_CRON_ERROR", error);
    return apiError("Gagal menjalankan scheduler pengingat.", 500);
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
