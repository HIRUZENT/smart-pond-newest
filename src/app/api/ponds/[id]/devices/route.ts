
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
  }>;
};

export async function POST(
  request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;

  const body = await request.json().catch(() => null);

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return apiError("Payload tidak valid.");
  }

  const pond = await prisma.pond.findUnique({
    where: {
      id,
    },
  });

  if (!pond) {
    return apiError("Kolam tidak ditemukan.", 404);
  }

  const deviceCode =
    typeof body.deviceCode === "string"
      ? body.deviceCode.trim()
      : "";

  const type = body.type;

  const topic =
    typeof body.topic === "string"
      ? body.topic.trim()
      : "";

  const endpoint =
    typeof body.endpoint === "string"
      ? body.endpoint.trim()
      : "";

  const tokenId =
    typeof body.tokenId === "string"
      ? body.tokenId.trim()
      : "";

  if (!deviceCode || deviceCode.length > 100) {
    return apiError("Identitas perangkat tidak valid.");
  }

  if (type !== "SENSOR" && type !== "FEEDER") {
    return apiError("Jenis perangkat tidak valid.");
  }

  if (topic.length > 191) {
    return apiError("Topic maksimal 191 karakter.");
  }

  if (endpoint.length > 500) {
    return apiError("Endpoint maksimal 500 karakter.");
  }

  if (tokenId.length > 191) {
    return apiError("Token ID maksimal 191 karakter.");
  }

  if (
    body.isActive !== undefined &&
    typeof body.isActive !== "boolean"
  ) {
    return apiError("Status perangkat tidak valid.");
  }

  try {
    const data = await prisma.$transaction(
      async (tx) => {
        const device = await tx.device.create({
          data: {
            pondId: id,

            name:
              type === "FEEDER"
                ? "Auto Feeder"
                : "Sensor",

            deviceCode,
            type,

            topic: topic || null,
            endpoint: endpoint || null,
            tokenId: tokenId || null,

            isActive: body.isActive ?? true,

            createdById: auth.context.user.id,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: auth.context.user.id,
            action: "CREATE_DEVICE",
            entityType: "DEVICE",
            entityId: device.id,

            afterData: {
              pondId: id,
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
    const { tokenId: savedTokenId, ...safeData } = data;

    return NextResponse.json(
      {
        success: true,
        message: "Perangkat berhasil ditambahkan.",
        data: {
          ...safeData,
          hasToken: Boolean(savedTokenId),
        },
      },
      {
        status: 201,
      }
    );

  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return apiError(
        "Serial ID atau Token ID sudah digunakan.",
        409
      );
    }

    console.error("CREATE_DEVICE", error);

    return apiError(
      "Gagal menambahkan perangkat.",
      500
    );
  }
}
