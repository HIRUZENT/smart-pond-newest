import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { isDevicePresenceOnline, readDevicePresence } from "@/lib/iot/firebase-admin";
import { isDeviceArchived } from "@/lib/iot/device-archive";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const pondId = request.nextUrl.searchParams.get("pondId");
  const unassigned = request.nextUrl.searchParams.get("unassigned") === "true";

  if (unassigned && pondId) {
    return apiError("Gunakan pondId atau unassigned, bukan keduanya.", 400);
  }

  const where = unassigned
    ? { pondId: null, isActive: true }
    : pondId
      ? { pondId }
      : { pondId: { not: null } };

  const data = await prisma.device.findMany({
    where,
    select: {
      id: true,
      pondId: true,
      name: true,
      deviceCode: true,
      type: true,
      isActive: true,
      isOnline: true,
      lastSeenAt: true,
      metadata: true,
      feederDoseGramsPerThrow: true,
      pond: { select: { id: true, name: true } },
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  try {
    const visibleDevices = data.filter((device) => !isDeviceArchived(device.metadata));
    const realtimeData = await Promise.all(
      visibleDevices.map(async (device) => {
        const presence = await readDevicePresence(device.deviceCode);
        const { metadata: _metadata, ...safeDevice } = device;
        void _metadata;
        return {
          ...safeDevice,
          isOnline: device.isActive && isDevicePresenceOnline(presence),
          lastSeenAt: presence.lastSeenAt > 0
            ? new Date(presence.lastSeenAt).toISOString()
            : null,
          feederDoseGramsPerThrow: device.feederDoseGramsPerThrow?.toString() ?? null,
        };
      })
    );

    return NextResponse.json({
      success: true,
      data: realtimeData,
    }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("DEVICES_RTDB_PRESENCE_ERROR", error);
    return apiError("Gagal membaca status perangkat dari Firebase Realtime Database.", 503);
  }
}

// Pendaftaran perangkat dilakukan oleh alat melalui /api/iot/devices/register.
// Endpoint ini tidak lagi membuat perangkat secara manual dari browser.
export async function POST() {
  return apiError(
    "Pendaftaran perangkat dilakukan otomatis oleh alat melalui POST /api/iot/devices/register.",
    410
  );
}
