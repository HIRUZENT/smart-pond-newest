import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";
import { isDevicePresenceOnline, readDevicePresence } from "@/lib/iot/firebase-admin";
import { isDeviceArchived } from "@/lib/iot/device-archive";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(
  _request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;

  const data = await prisma.pond.findUnique({
    where: {
      id,
    },

    include: {
      devices: {
        orderBy: {
          createdAt: "desc",
        },

        select: {
          id: true,
          pondId: true,
          name: true,
          deviceCode: true,
          type: true,
          topic: true,
          endpoint: true,
          tokenId: true,
          isActive: true,
          isOnline: true,
          lastSeenAt: true,
          metadata: true,
          feederDoseGramsPerThrow: true,
          createdAt: true,
          updatedAt: true,
        },
      },

      _count: {
        select: {
          waterReadings: true,
          activities: true,
        },
      },
    },
  });

  if (!data) {
    return apiError("Kolam tidak ditemukan.", 404);
  }

  // Token asli tidak dikirim ke browser.

  try {
    const safeDevices = await Promise.all(
      data.devices
        .filter((device) => !isDeviceArchived(device.metadata))
        .map(async (device) => {
          const { tokenId, metadata: _metadata, ...safeDevice } = device;
          void _metadata;
          const presence = await readDevicePresence(device.deviceCode);
          return {
            ...safeDevice,
            isOnline: device.isActive && isDevicePresenceOnline(presence),
            lastSeenAt: presence.lastSeenAt > 0 ? new Date(presence.lastSeenAt) : null,
            hasToken: Boolean(tokenId),
          };
        })
    );

    return NextResponse.json({
      success: true,
      data: {
        ...data,
        devices: safeDevices,
      },
    });
  } catch (error) {
    console.error("POND_DEVICE_PRESENCE_READ_ERROR", error);
    return apiError("Gagal membaca status perangkat dari Firebase Realtime Database.", 503);
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError("Payload tidak valid.");

  const existing = await prisma.pond.findUnique({ where: { id } });
  if (!existing) return apiError("Kolam tidak ditemukan.", 404);

  const name = body.name === undefined ? undefined : String(body.name).trim();
  const description =
    body.description === undefined ? undefined : String(body.description).trim();
  if (name !== undefined && (!name || name.length > 100)) return apiError("Nama kolam tidak valid.");
  if (description !== undefined && description.length > 2000) {
    return apiError("Deskripsi kolam maksimal 2.000 karakter.");
  }

  try {
    const data = await prisma.$transaction(async (tx) => {
      const updated = await tx.pond.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(description !== undefined ? { description: description || null } : {}),
          ...(body.isActive === true || body.isActive === "true" ? { isActive: true } : {}),
          ...(body.isActive === false || body.isActive === "false" ? { isActive: false } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "UPDATE_POND",
          entityType: "POND",
          entityId: id,
          beforeData: { name: existing.name, description: existing.description, isActive: existing.isActive },
          afterData: { name: updated.name, description: updated.description, isActive: updated.isActive },
        },
      });
      return updated;
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (isPrismaUniqueError(error)) return apiError("Nama kolam sudah digunakan.", 409);
    console.error("UPDATE_POND", error);
    return apiError("Gagal memperbarui kolam.", 500);
  }
}
