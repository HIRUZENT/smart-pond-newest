
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

import { authorizeApi } from "@/lib/auth/authorization";

import {
  apiError,
  isPrismaUniqueError,
} from "@/lib/api-response";
import { DEFAULT_POND_WATER_THRESHOLDS } from "@/lib/water-quality-thresholds";

// ======================================================
// GET: DAFTAR KOLAM
// ======================================================

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) {
    return auth.response;
  }

  const search =
    request.nextUrl.searchParams
      .get("search")
      ?.trim() ?? "";

  const active =
    request.nextUrl.searchParams.get("active");

  const where = {
    ...(search
      ? {
          OR: [
            {
              name: {
                contains: search,
              },
            },
            {
              description: {
                contains: search,
              },
            },
          ],
        }
      : {}),

    ...(active === "true" || active === "false"
      ? {
          isActive: active === "true",
        }
      : {}),
  };

  const [data, total] = await prisma.$transaction([
    prisma.pond.findMany({
      where,

      include: {
        _count: {
          select: {
            devices: true,
            waterReadings: true,
            activities: true,
          },
        },

        devices: {
          select: {
            id: true,
            name: true,
            deviceCode: true,
            type: true,
            isActive: true,
            lastSeenAt: true,
          },
          orderBy: {
            createdAt: "desc",
          },
        },
      },

      orderBy: {
        name: "asc",
      },
    }),

    prisma.pond.count({
      where,
    }),
  ]);

  return NextResponse.json({
    success: true,
    data,
    total,
  });
}

// ======================================================
// POST: TAMBAH KOLAM
// ======================================================

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) {
    return auth.response;
  }

  const body = await request.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return apiError("Payload tidak valid.");
  }

  const name =
    typeof body.name === "string"
      ? body.name.trim()
      : "";

  const description =
    typeof body.description === "string"
      ? body.description.trim()
      : "";

  if (!name || name.length > 100) {
    return apiError(
      "Nama kolam wajib diisi (maksimal 100 karakter)."
    );
  }

  try {
    const data = await prisma.$transaction(
      async (tx) => {

        const pond = await tx.pond.create({
          data: {
            name,
            description: description || null,
            createdById: auth.context.user.id,
            // Initialize pond-specific FR-1 thresholds at creation time.
            phMinimum: DEFAULT_POND_WATER_THRESHOLDS.PH.minimum,
            phMaximum: DEFAULT_POND_WATER_THRESHOLDS.PH.maximum,
            temperatureMinimum: DEFAULT_POND_WATER_THRESHOLDS.TEMPERATURE.minimum,
            temperatureMaximum: DEFAULT_POND_WATER_THRESHOLDS.TEMPERATURE.maximum,
            tdsMinimum: DEFAULT_POND_WATER_THRESHOLDS.TDS.minimum,
            tdsMaximum: DEFAULT_POND_WATER_THRESHOLDS.TDS.maximum,
          },
        });

        // Audit log
        await tx.auditLog.create({
          data: {
            actorId: auth.context.user.id,

            action: "CREATE_POND",

            entityType: "POND",

            entityId: pond.id,

            afterData: {
              name: pond.name,
              description: pond.description,
              isActive: pond.isActive,
            },
          },
        });

        return pond;
      }
    );

    return NextResponse.json(
      {
        success: true,
        message: "Kolam berhasil ditambahkan.",
        data,
      },
      {
        status: 201,
      }
    );

  } catch (error) {

    if (isPrismaUniqueError(error)) {
      return apiError(
        "Nama kolam sudah digunakan.",
        409
      );
    }

    console.error("CREATE_POND", error);

    return apiError(
      "Gagal membuat kolam.",
      500
    );
  }
}
