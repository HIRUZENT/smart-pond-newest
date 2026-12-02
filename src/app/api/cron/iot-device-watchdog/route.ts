import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-response";
import { runDeviceWatchdog } from "@/lib/iot/device-watchdog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return apiError("CRON_SECRET belum dikonfigurasi.", 500);
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return apiError("Akses scheduler tidak diizinkan.", 401);
  }

  try {
    const summary = await runDeviceWatchdog();
    return NextResponse.json({ success: true, summary });
  } catch (error) {
    console.error("IOT_DEVICE_WATCHDOG_CRON_ERROR", error);
    return apiError("Gagal memeriksa status perangkat.", 500);
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
