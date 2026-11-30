import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError, isPrismaUniqueError } from "@/lib/api-response";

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
          lastSeenAt: true,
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

  const safeData = {
    ...data,

    devices: data.devices.map((device) => {
      const { tokenId, ...safeDevice } = device;

      return {
        ...safeDevice,
        hasToken: Boolean(tokenId),
      };
    }),
  };

  return NextResponse.json({
    success: true,
    data: safeData,
  });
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
  if (name !== undefined && (!name || name.length > 100)) return apiError("Nama kolam tidak valid.");

  try {
    const data = await prisma.$transaction(async (tx) => {
      const updated = await tx.pond.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(body.description !== undefined ? { description: String(body.description).trim() || null } : {}),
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
