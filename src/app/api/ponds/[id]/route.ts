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

type PondRouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(
  _request: NextRequest,
  { params }: PondRouteContext
) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;

  if (!id || typeof id !== "string") {
    return NextResponse.json(
      {
        success: false,
        message: "ID kolam tidak valid.",
      },
      { status: 400 }
    );
  }

  try {
    const deletedPond = await prisma.$transaction(
      async (tx) => {
        // 1. Pastikan kolam tersedia.
        const pond = await tx.pond.findUnique({
          where: { id },
          select: {
            id: true,
            name: true,
          },
        });

        if (!pond) {
          throw new Error("POND_NOT_FOUND");
        }

        // 2. Ambil semua ID data terkait.
        const [devices, rules, readings] =
          await Promise.all([
            tx.device.findMany({
              where: { pondId: id },
              select: { id: true },
            }),

            tx.reminderRule.findMany({
              where: { pondId: id },
              select: { id: true },
            }),

            tx.waterQualityReading.findMany({
              where: { pondId: id },
              select: { id: true },
            }),
          ]);

        const deviceIds = devices.map((item) => item.id);
        const ruleIds = rules.map((item) => item.id);
        const readingIds = readings.map((item) => item.id);

        // 3. Cari telemetri perangkat.
        const metrics = await tx.deviceMetricReading.findMany({
          where: {
            OR: [
              { pondId: id },
              ...(deviceIds.length
                ? [{ deviceId: { in: deviceIds } }]
                : []),
            ],
          },
          select: { id: true },
        });

        const metricIds = metrics.map((item) => item.id);

        // 4. Cari semua event pengingat terkait.
        const eventWhere = {
          OR: [
            { pondId: id },
            ...(ruleIds.length
              ? [{ ruleId: { in: ruleIds } }]
              : []),
            ...(readingIds.length
              ? [{ sourceWaterReadingId: { in: readingIds } }]
              : []),
            ...(metricIds.length
              ? [{ sourceDeviceMetricReadingId: { in: metricIds } }]
              : []),
          ],
        };

        const events = await tx.reminderEvent.findMany({
          where: eventWhere,
          select: { id: true },
        });

        const eventIds = events.map((item) => item.id);

        // 5. Cari aktivitas yang terkait.
        const activityWhere = {
          OR: [
            { pondId: id },
            ...(eventIds.length
              ? [{ reminderEventId: { in: eventIds } }]
              : []),
          ],
        };

        const activities = await tx.operationalActivity.findMany({
          where: activityWhere,
          select: { id: true },
        });

        const activityIds = activities.map((item) => item.id);

        // 6. Hapus lampiran aktivitas.
        // Hanya metadata database yang dihapus.
        if (activityIds.length) {
          await tx.activityAttachment.deleteMany({
            where: {
              activityId: { in: activityIds },
            },
          });

          // 7. Hapus riwayat perubahan status.
          await tx.activityStatusHistory.deleteMany({
            where: {
              activityId: { in: activityIds },
            },
          });

          // 8. Hapus pengeluaran aktivitas.
          await tx.activityExpense.deleteMany({
            where: {
              activityId: { in: activityIds },
            },
          });
        }

        // 9. Hapus eksekusi feeder.
        // Relasi inventoryMovement akan menjadi NULL,
        // bukan menghapus ledger persediaan.
        await tx.feederExecution.deleteMany({
          where: {
            OR: [
              { pondId: id },
              ...(deviceIds.length
                ? [{ deviceId: { in: deviceIds } }]
                : []),
              ...(eventIds.length
                ? [{ reminderEventId: { in: eventIds } }]
                : []),
              ...(activityIds.length
                ? [{ activityId: { in: activityIds } }]
                : []),
            ],
          },
        });

        // 10. Hapus penerima notifikasi secara otomatis
        // melalui Cascade saat event dihapus.
        await tx.reminderEvent.deleteMany({
          where: eventWhere,
        });

        // 11. Hapus aturan pengingat kolam.
        // ConditionGroups, Conditions, dan InventoryActions
        // mengikuti Cascade yang sudah ditentukan Prisma.
        await tx.reminderRule.deleteMany({
          where: { pondId: id },
        });

        // 12. Hapus aktivitas operasional.
        await tx.operationalActivity.deleteMany({
          where: activityWhere,
        });

        // 13. Hapus riwayat pembacaan sensor.
        await tx.waterQualityReading.deleteMany({
          where: { pondId: id },
        });

        // 14. Hapus riwayat telemetri perangkat.
        await tx.deviceMetricReading.deleteMany({
          where: {
            OR: [
              { pondId: id },
              ...(deviceIds.length
                ? [{ deviceId: { in: deviceIds } }]
                : []),
            ],
          },
        });

        // 15. Hapus perangkat yang terhubung.
        await tx.device.deleteMany({
          where: { pondId: id },
        });

        // 16. Hapus kolam secara permanen.
        await tx.pond.delete({
          where: { id },
        });

        return pond;
      },
      {
        maxWait: 10000,
        timeout: 30000,
      }
    );

    return NextResponse.json({
      success: true,
      message: `Kolam ${deletedPond.name} berhasil dihapus permanen.`,
      data: {
        id: deletedPond.id,
        name: deletedPond.name,
      },
    });
  } catch (error) {
    console.error("POND_DELETE_ERROR:", error);

    if (
      error instanceof Error &&
      error.message === "POND_NOT_FOUND"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Kolam tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    const code =
      typeof error === "object" &&
        error !== null &&
        "code" in error
        ? (error as { code?: string }).code
        : undefined;

    if (code === "P2003") {
      return NextResponse.json(
        {
          success: false,
          message:
            "Kolam tidak dapat dihapus karena masih memiliki relasi data yang belum ditangani.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message:
          "Gagal menghapus kolam. Seluruh perubahan database telah dibatalkan.",
      },
      { status: 500 }
    );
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
