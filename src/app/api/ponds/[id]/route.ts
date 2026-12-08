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
  const auth = await authorizeApi(["ADMIN"]);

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
  const auth = await authorizeApi(["ADMIN"]);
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

  let thresholdUpdates: {
    phMinimum?: number;
    phMaximum?: number;
    temperatureMinimum?: number;
    temperatureMaximum?: number;
    tdsMinimum?: number;
    tdsMaximum?: number;
  } = {};

  if (body.waterQualityThresholds !== undefined) {
    const input = body.waterQualityThresholds;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return apiError("Data ambang batas kualitas air tidak valid.");
    }

    const keys = [
      "phMinimum",
      "phMaximum",
      "temperatureMinimum",
      "temperatureMaximum",
      "tdsMinimum",
      "tdsMaximum",
    ] as const;

    const parsed = {} as Record<(typeof keys)[number], number>;
    for (const key of keys) {
      const raw = input[key];
      if ((typeof raw !== "number" && typeof raw !== "string") || String(raw).trim() === "") {
        return apiError(`Nilai ${key} wajib diisi dengan angka yang valid.`);
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || Math.abs(value * 100 - Math.round(value * 100)) > 0.000001) {
        return apiError(`Nilai ${key} harus berupa angka maksimal dua desimal.`);
      }
      parsed[key] = value;
    }

    if (parsed.phMinimum < 0 || parsed.phMaximum > 14 || parsed.phMinimum >= parsed.phMaximum) {
      return apiError("Rentang pH harus berada pada 0–14 dan batas minimum harus lebih kecil dari maksimum.");
    }
    if (parsed.temperatureMinimum < 0 || parsed.temperatureMaximum > 100 || parsed.temperatureMinimum >= parsed.temperatureMaximum) {
      return apiError("Rentang suhu harus berada pada 0–100 °C dan batas minimum harus lebih kecil dari maksimum.");
    }
    if (parsed.tdsMinimum < 0 || parsed.tdsMaximum > 999.99 || parsed.tdsMinimum >= parsed.tdsMaximum) {
      return apiError("Rentang TDS harus berada pada 0–999,99 mg/L dan batas minimum harus lebih kecil dari maksimum.");
    }

    thresholdUpdates = {
      phMinimum: parsed.phMinimum,
      phMaximum: parsed.phMaximum,
      temperatureMinimum: parsed.temperatureMinimum,
      temperatureMaximum: parsed.temperatureMaximum,
      tdsMinimum: parsed.tdsMinimum,
      tdsMaximum: parsed.tdsMaximum,
    };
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
          ...thresholdUpdates,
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
            phMinimum: Number(existing.phMinimum),
            phMaximum: Number(existing.phMaximum),
            temperatureMinimum: Number(existing.temperatureMinimum),
            temperatureMaximum: Number(existing.temperatureMaximum),
            tdsMinimum: Number(existing.tdsMinimum),
            tdsMaximum: Number(existing.tdsMaximum),
          },
          afterData: {
            name: updated.name,
            description: updated.description,
            isActive: updated.isActive,
            phMinimum: Number(updated.phMinimum),
            phMaximum: Number(updated.phMaximum),
            temperatureMinimum: Number(updated.temperatureMinimum),
            temperatureMaximum: Number(updated.temperatureMaximum),
            tdsMinimum: Number(updated.tdsMinimum),
            tdsMaximum: Number(updated.tdsMaximum),
          },
        },
      });
      return updated;
    });
    return NextResponse.json({
      success: true,
      data: {
        ...data,
        waterQualityThresholds: {
          phMinimum: Number(data.phMinimum),
          phMaximum: Number(data.phMaximum),
          temperatureMinimum: Number(data.temperatureMinimum),
          temperatureMaximum: Number(data.temperatureMaximum),
          tdsMinimum: Number(data.tdsMinimum),
          tdsMaximum: Number(data.tdsMaximum),
        },
      },
    });
  } catch (error) {
    if (isPrismaUniqueError(error)) return apiError("Nama kolam sudah digunakan.", 409);
    console.error("UPDATE_POND", error);
    return apiError("Gagal memperbarui kolam.", 500);
  }
}
