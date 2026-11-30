
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";

import {
  apiError,
  isPrismaUniqueError,
} from "@/lib/api-response";

type Ctx = {
  params: Promise<{
    id: string;
    deviceId: string;
  }>;
};

export async function PATCH(
  request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) {
    return auth.response;
  }

  const { id, deviceId } = await params;

  const body = await request.json().catch(() => null);

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return apiError("Payload tidak valid.");
  }

  const existing = await prisma.device.findFirst({
    where: {
      id: deviceId,
      pondId: id,
    },
  });

  if (!existing) {
    return apiError("Perangkat tidak ditemukan.", 404);
  }

  const data: {
    name?: string;
    deviceCode?: string;
    type?: "SENSOR" | "FEEDER";
    topic?: string | null;
    endpoint?: string | null;
    tokenId?: string | null;
    isActive?: boolean;
  } = {};

  if (body.deviceCode !== undefined) {
    if (typeof body.deviceCode !== "string") {
      return apiError("Identitas perangkat tidak valid.");
    }

    const deviceCode = body.deviceCode.trim();

    if (!deviceCode || deviceCode.length > 100) {
      return apiError("Identitas perangkat tidak valid.");
    }

    data.deviceCode = deviceCode;
  }

  if (body.type !== undefined) {
    if (
      body.type !== "SENSOR" &&
      body.type !== "FEEDER"
    ) {
      return apiError("Jenis perangkat tidak valid.");
    }

    data.type = body.type;
    data.name =
      body.type === "FEEDER"
        ? "Auto Feeder"
        : "Sensor";
  }

  if (body.topic !== undefined) {
    if (typeof body.topic !== "string") {
      return apiError("Topic tidak valid.");
    }

    const topic = body.topic.trim();

    if (topic.length > 191) {
      return apiError("Topic maksimal 191 karakter.");
    }

    data.topic = topic || null;
  }

  if (body.endpoint !== undefined) {
    if (typeof body.endpoint !== "string") {
      return apiError("Endpoint tidak valid.");
    }

    const endpoint = body.endpoint.trim();

    if (endpoint.length > 500) {
      return apiError("Endpoint maksimal 500 karakter.");
    }

    data.endpoint = endpoint || null;
  }

  // Token hanya berubah jika token baru diisi.
  // Token kosong tidak menghapus token lama.

  if (
    typeof body.tokenId === "string" &&
    body.tokenId.trim()
  ) {
    const tokenId = body.tokenId.trim();

    if (tokenId.length > 191) {
      return apiError("Token ID maksimal 191 karakter.");
    }

    data.tokenId = tokenId;
  }

  if (body.clearToken === true) {
    data.tokenId = null;
  }

  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") {
      return apiError("Status perangkat tidak valid.");
    }

    data.isActive = body.isActive;
  }

  try {
    const updated = await prisma.$transaction(
      async (tx) => {
        const device = await tx.device.update({
          where: {
            id: deviceId,
          },
          data,
        });

        await tx.auditLog.create({
          data: {
            actorId: auth.context.user.id,
            action: "UPDATE_DEVICE",
            entityType: "DEVICE",
            entityId: deviceId,

            beforeData: {
              pondId: existing.pondId,
              name: existing.name,
              deviceCode: existing.deviceCode,
              type: existing.type,
              topic: existing.topic,
              endpoint: existing.endpoint,
              isActive: existing.isActive,
              hasToken: Boolean(existing.tokenId),
            },

            afterData: {
              pondId: device.pondId,
              name: device.name,
              deviceCode: device.deviceCode,
              type: device.type,
              topic: device.topic,
              endpoint: device.endpoint,
              isActive: device.isActive,
              hasToken: Boolean(device.tokenId),
            },
          },
        });

        return device;
      }
    );

    // Token ID tidak dikirim ke frontend.
    const { tokenId, ...safeData } = updated;

    return NextResponse.json({
      success: true,
      message: "Perangkat berhasil diperbarui.",
      data: {
        ...safeData,
        hasToken: Boolean(tokenId),
      },
    });

  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return apiError(
        "Serial ID atau Token ID sudah digunakan.",
        409
      );
    }

    console.error("UPDATE_DEVICE", error);

    return apiError(
      "Gagal memperbarui perangkat.",
      500
    );
  }
}
