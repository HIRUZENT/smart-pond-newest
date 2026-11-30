
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { evaluateReminderRuleAgainstLatestReadings } from "@/lib/reminder-condition-evaluator";
import { sendPushToUsers } from "@/lib/web-push";

// ======================================================
// TYPES & CONSTANTS
// ======================================================

type Ctx = {
  params: Promise<{
    id: string;
  }>;
};

const ACTION_MODES = [
  "MANUAL",
  "AUTOMATIC",
  "BOTH",
] as const;

// ======================================================
// HELPER
// ======================================================

function isFiniteNumber(value: unknown): boolean {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return false;
  }

  if (
    typeof value === "string" &&
    value.trim() === ""
  ) {
    return false;
  }

  return Number.isFinite(Number(value));
}

function normalizeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  return Number(value);
}

// ======================================================
// GET — DETAIL JADWAL & PENGINGAT
// ======================================================

export async function GET(
  _request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi([
    "ADMIN",
    "PENGELOLA",
  ]);

  if (!auth.ok) return auth.response;

  const { id } = await params;

  const data = await prisma.reminderRule.findUnique({
    where: {
      id,
    },

    include: {
      pond: {
        select: {
          id: true,
          name: true,
          description: true,
        },
      },

      assignedTo: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },

      triggerItem: {
        select: {
          id: true,
          name: true,
          unit: true,
          currentStock: true,
          minimumStock: true,
        },
      },

      feederDevice: {
        select: {
          id: true,
          name: true,
          deviceCode: true,
          isActive: true,
        },
      },

      feedItem: {
        select: {
          id: true,
          name: true,
          unit: true,
          currentStock: true,
        },
      },

      conditionGroups: {
        include: {
          conditions: true,
        },

        orderBy: {
          groupOrder: "asc",
        },
      },

      inventoryActions: {
        include: {
          item: {
            select: {
              id: true,
              name: true,
              unit: true,
            },
          },
        },

        orderBy: {
          createdAt: "asc",
        },
      },

      _count: {
        select: {
          events: true,
        },
      },
    },
  });

  if (!data) {
    return apiError(
      "Aturan pengingat tidak ditemukan.",
      404
    );
  }

  return NextResponse.json({
    success: true,
    data,
  });
}

// ======================================================
// PATCH — UPDATE JADWAL & PENGINGAT
// ======================================================

export async function PATCH(
  request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi([
    "ADMIN",
    "PENGELOLA",
  ]);

  if (!auth.ok) return auth.response;

  const { id } = await params;

  const body = await request.json().catch(() => null);

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return apiError("Data perubahan tidak valid.");
  }

  try {
    // ==================================================
    // CHECK EXISTING REMINDER
    // ==================================================

    const existing = await prisma.reminderRule.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      return apiError(
        "Aturan pengingat tidak ditemukan.",
        404
      );
    }

    // ==================================================
    // VALIDATE NAME
    // ==================================================

    if (
      body.name !== undefined &&
      (
        typeof body.name !== "string" ||
        !body.name.trim()
      )
    ) {
      return apiError(
        "Nama pengingat tidak boleh kosong."
      );
    }

    // ==================================================
    // VALIDATE ACTIVE STATUS
    // ==================================================

    if (
      body.isActive !== undefined &&
      typeof body.isActive !== "boolean"
    ) {
      return apiError(
        "Status pengingat tidak valid."
      );
    }

    // ==================================================
    // VALIDATE ACTION MODE
    // ==================================================

    if (
      body.actionMode !== undefined &&
      !ACTION_MODES.includes(body.actionMode)
    ) {
      return apiError(
        "Mode tindakan tidak valid."
      );
    }

    const nextActionMode =
      body.actionMode ?? existing.actionMode;

    if (
      nextActionMode !== "MANUAL" &&
      (
        !existing.feederDeviceId ||
        !existing.feedItemId ||
        !existing.throwCount ||
        existing.throwCount <= 0
      )
    ) {
      return apiError(
        "Konfigurasi automatic feeder belum lengkap."
      );
    }

    // ==================================================
    // VALIDATE INSTRUCTION
    // ==================================================

    if (
      body.instruction !== undefined &&
      body.instruction !== null &&
      typeof body.instruction !== "string"
    ) {
      return apiError(
        "Instruksi tindakan tidak valid."
      );
    }

    // ==================================================
    // VALIDATE THRESHOLD VALUES
    // ==================================================

    for (const field of [
      "minimumValue",
      "maximumValue",
    ] as const) {
      const value = body[field];

      if (
        value !== undefined &&
        value !== null &&
        value !== "" &&
        !isFiniteNumber(value)
      ) {
        return apiError(
          "Nilai ambang batas harus berupa angka yang valid."
        );
      }
    }

    const minimumValue =
      body.minimumValue !== undefined
        ? normalizeNumber(body.minimumValue)
        : existing.minimumValue === null
          ? null
          : Number(existing.minimumValue);

    const maximumValue =
      body.maximumValue !== undefined
        ? normalizeNumber(body.maximumValue)
        : existing.maximumValue === null
          ? null
          : Number(existing.maximumValue);

    if (existing.triggerType === "WATER_QUALITY") {
      if (
        minimumValue === null &&
        maximumValue === null
      ) {
        return apiError(
          "Minimal satu ambang batas kualitas air wajib diisi."
        );
      }
    }

    if (
      minimumValue !== null &&
      maximumValue !== null &&
      minimumValue > maximumValue
    ) {
      return apiError(
        "Batas minimum tidak boleh lebih besar dari batas maksimum."
      );
    }

    // ==================================================
    // VALIDATE SCHEDULE
    // ==================================================

    let scheduledAt: Date | null | undefined;

    if (body.scheduledAt !== undefined) {
      if (
        body.scheduledAt !== null &&
        body.scheduledAt !== "" &&
        typeof body.scheduledAt !== "string"
      ) {
        return apiError("Format jadwal tidak valid.");
      }

      scheduledAt = body.scheduledAt
        ? new Date(body.scheduledAt)
        : null;

      if (
        scheduledAt &&
        Number.isNaN(scheduledAt.getTime())
      ) {
        return apiError(
          "Tanggal jadwal tidak valid."
        );
      }
    }

    if (
      existing.triggerType === "MAINTENANCE_SCHEDULE" &&
      scheduledAt === null
    ) {
      return apiError(
        "Jadwal pemeliharaan tidak boleh dikosongkan."
      );
    }

    // ==================================================
    // UPDATE DATABASE
    // ==================================================

    const data = await prisma.reminderRule.update({
      where: {
        id,
      },

      data: {
        ...(body.name !== undefined
          ? {
              name: body.name.trim(),
            }
          : {}),

        ...(body.isActive !== undefined
          ? {
              isActive: body.isActive,
            }
          : {}),

        ...(body.instruction !== undefined
          ? {
              instruction:
                body.instruction?.trim() || null,
            }
          : {}),

        ...(body.actionMode !== undefined
          ? {
              actionMode: body.actionMode,
            }
          : {}),

        ...(body.minimumValue !== undefined
          ? {
              minimumValue,
            }
          : {}),

        ...(body.maximumValue !== undefined
          ? {
              maximumValue,
            }
          : {}),

        ...(scheduledAt !== undefined
          ? {
              scheduledAt,
              nextRunAt: scheduledAt,
            }
          : {}),
      },

      include: {
        pond: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },

        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        triggerItem: {
          select: {
            id: true,
            name: true,
            unit: true,
            currentStock: true,
            minimumStock: true,
          },
        },

        feederDevice: {
          select: {
            id: true,
            name: true,
            deviceCode: true,
            isActive: true,
          },
        },

        feedItem: {
          select: {
            id: true,
            name: true,
            unit: true,
            currentStock: true,
          },
        },

        conditionGroups: {
          include: {
            conditions: true,
          },

          orderBy: {
            groupOrder: "asc",
          },
        },

        inventoryActions: {
          include: {
            item: {
              select: {
                id: true,
                name: true,
                unit: true,
              },
            },
          },
        },

        _count: {
          select: {
            events: true,
          },
        },
      },
    });

    // ==================================================
    // SUCCESS RESPONSE
    // ==================================================

    const message =
      body.isActive !== undefined
        ? body.isActive
          ? "Pengingat berhasil diaktifkan."
          : "Pengingat berhasil dinonaktifkan."
        : "Jadwal & pengingat berhasil diperbarui.";

    // Saat aturan DEVICE_METRIC aktif (termasuk saat diaktifkan kembali),
    // evaluasi langsung pembacaan terakhir yang sudah tersimpan.
    let evaluationError = false;
    const pushJobs =
      data.isActive && data.triggerType === "DEVICE_METRIC"
        ? await prisma
            .$transaction((tx) =>
              evaluateReminderRuleAgainstLatestReadings(tx, data.id)
            )
            .catch((error) => {
              evaluationError = true;
              console.error("[REMINDER_UPDATE_EVALUATION_ERROR]", error);
              return [];
            })
        : [];

    let pushSent = 0;
    let pushFailed = 0;

    for (const job of pushJobs) {
      try {
        const result = await sendPushToUsers(job.userIds, job.payload);
        pushSent += result.sent;
        pushFailed += result.failed;
      } catch (error) {
        pushFailed += job.userIds.length;
        console.error("[REMINDER_UPDATE_PUSH_ERROR]", error);
      }
    }

    return NextResponse.json({
      success: true,
      message,
      data,
      evaluation: {
        attempted: data.isActive && data.triggerType === "DEVICE_METRIC",
        error: evaluationError,
      },
      notifications: {
        jobs: pushJobs.length,
        sent: pushSent,
        failed: pushFailed,
      },
    });
  } catch (error) {
    console.error(
      "[REMINDER_PATCH_ERROR]",
      error
    );

    return apiError(
      "Gagal memperbarui jadwal & pengingat.",
      500
    );
  }
}

// ======================================================
// DELETE — HAPUS JADWAL & PENGINGAT
// ======================================================

export async function DELETE(
  _request: NextRequest,
  { params }: Ctx
) {
  const auth = await authorizeApi([
    "ADMIN",
    "PENGELOLA",
  ]);

  if (!auth.ok) return auth.response;

  const { id } = await params;

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // ==============================================
        // CHECK EXISTING REMINDER
        // ==============================================

        const existing = await tx.reminderRule.findUnique({
          where: {
            id,
          },

          select: {
            id: true,
            name: true,

            _count: {
              select: {
                events: true,
              },
            },
          },
        });

        if (!existing) {
          return {
            status: "NOT_FOUND" as const,
          };
        }

        // ==============================================
        // PROTECT REMINDER HISTORY
        // ==============================================

        if (existing._count.events > 0) {
          return {
            status: "HAS_HISTORY" as const,
          };
        }

        // ==============================================
        // DELETE REMINDER
        // ==============================================

        await tx.reminderRule.delete({
          where: {
            id,
          },
        });

        return {
          status: "DELETED" as const,
          name: existing.name,
        };
      },
      {
        isolationLevel: "Serializable",
      }
    );

    if (result.status === "NOT_FOUND") {
      return apiError(
        "Aturan pengingat tidak ditemukan.",
        404
      );
    }

    if (result.status === "HAS_HISTORY") {
      return apiError(
        "Pengingat memiliki riwayat kejadian. Silakan nonaktifkan pengingat untuk mempertahankan histori.",
        409
      );
    }

    return NextResponse.json({
      success: true,
      message: `Pengingat "${result.name}" berhasil dihapus.`,
    });
  } catch (error) {
    console.error(
      "[REMINDER_DELETE_ERROR]",
      error
    );

    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error
        ? error.code
        : null;

    if (code === "P2003" || code === "P2014") {
      return apiError(
        "Pengingat masih memiliki relasi data dan tidak dapat dihapus. Silakan nonaktifkan pengingat.",
        409
      );
    }

    if (code === "P2034") {
      return apiError(
        "Terjadi perubahan data bersamaan. Silakan coba kembali.",
        409
      );
    }

    return apiError(
      "Gagal menghapus jadwal & pengingat.",
      500
    );
  }
}
