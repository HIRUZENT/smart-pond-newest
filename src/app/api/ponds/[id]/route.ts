import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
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

  const data = await prisma.pond.findFirst({
    where: {
      id,
      deletedAt: null,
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
  if (!body || typeof body !== "object" || Array.isArray(body)) return apiError("Payload tidak valid.");

  const existing = await prisma.pond.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });
  if (!existing) return apiError("Kolam tidak ditemukan.", 404);

  const name = body.name === undefined ? undefined : String(body.name).trim();
  const description =
    body.description === undefined ? undefined : String(body.description).trim();
  if (name !== undefined && (!name || name.length > 100)) return apiError("Nama kolam tidak valid.");
  if (description !== undefined && description.length > 2000) {
    return apiError("Deskripsi kolam maksimal 2.000 karakter.");
  }

  const thresholdData: Record<string, number> = {};
  if (body.waterQualityThresholds !== undefined) {
    const rawThresholds = body.waterQualityThresholds;
    if (!rawThresholds || typeof rawThresholds !== "object" || Array.isArray(rawThresholds)) {
      return apiError("Konfigurasi ambang batas kualitas air tidak valid.");
    }

    const thresholdKeys = [
      "phMinimum",
      "phMaximum",
      "temperatureMinimum",
      "temperatureMaximum",
      "tdsMinimum",
      "tdsMaximum",
    ] as const;

    for (const key of thresholdKeys) {
      const rawValue = (rawThresholds as Record<string, unknown>)[key];
      const value = Number(rawValue);
      const decimals = String(rawValue).split(".")[1]?.length ?? 0;
      if (rawValue === undefined || rawValue === null || String(rawValue).trim() === "" || !Number.isFinite(value) || decimals > 2) {
        return apiError(`Nilai ${key} harus berupa angka valid maksimal dua angka desimal.`);
      }
      thresholdData[key] = value;
    }

    if (
      thresholdData.phMinimum < 0 ||
      thresholdData.phMaximum > 14 ||
      thresholdData.phMinimum > thresholdData.phMaximum
    ) {
      return apiError("Rentang pH harus berada pada 0–14 dan nilai minimum tidak boleh melebihi maksimum.");
    }

    if (
      thresholdData.temperatureMinimum < 0 ||
      thresholdData.tdsMinimum < 0 ||
      thresholdData.temperatureMinimum > thresholdData.temperatureMaximum ||
      thresholdData.tdsMinimum > thresholdData.tdsMaximum
    ) {
      return apiError("Nilai minimum suhu dan TDS tidak boleh negatif atau melebihi nilai maksimum.");
    }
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
          ...(thresholdData as Prisma.PondUpdateInput),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "UPDATE_POND",
          entityType: "POND",
          entityId: id,
          beforeData: {
            name: existing.name,
            description: existing.description,
            isActive: existing.isActive,
            phMinimum: existing.phMinimum.toString(),
            phMaximum: existing.phMaximum.toString(),
            temperatureMinimum: existing.temperatureMinimum.toString(),
            temperatureMaximum: existing.temperatureMaximum.toString(),
            tdsMinimum: existing.tdsMinimum.toString(),
            tdsMaximum: existing.tdsMaximum.toString(),
          },
          afterData: {
            name: updated.name,
            description: updated.description,
            isActive: updated.isActive,
            phMinimum: updated.phMinimum.toString(),
            phMaximum: updated.phMaximum.toString(),
            temperatureMinimum: updated.temperatureMinimum.toString(),
            temperatureMaximum: updated.temperatureMaximum.toString(),
            tdsMinimum: updated.tdsMinimum.toString(),
            tdsMaximum: updated.tdsMaximum.toString(),
          },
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


export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const existing = await prisma.pond.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, name: true, isActive: true },
  });
  if (!existing) return apiError("Kolam tidak ditemukan.", 404);

  try {
    const deletedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.pond.update({
        where: { id },
        data: { deletedAt, isActive: false },
      });
      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "SOFT_DELETE_POND",
          entityType: "POND",
          entityId: id,
          beforeData: { name: existing.name, isActive: existing.isActive },
          afterData: { deletedAt: deletedAt.toISOString(), isActive: false },
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: `Kolam "${existing.name}" berhasil dihapus dari tampilan website. Data database dan riwayatnya tetap disimpan.`,
    });
  } catch (error) {
    console.error("SOFT_DELETE_POND", error);
    return apiError("Gagal menghapus kolam dari tampilan website.", 500);
  }
}
