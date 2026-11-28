
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

type Context = {
  params: Promise<{ id: string }>;
};

// ======================================================
// PATCH: UPDATE STATUS / DATA PENGINGAT
// ======================================================

export async function PATCH(
  request: NextRequest,
  { params }: Context
) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return apiError("Data perubahan tidak valid.");
    }

    const existing = await prisma.reminderRule.findUnique({
      where: { id },
    });

    if (!existing) {
      return apiError(
        "Aturan pengingat tidak ditemukan.",
        404
      );
    }

    const data: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();

      if (!name) {
        return apiError("Nama pengingat wajib diisi.");
      }

      data.name = name;
    }

    if (typeof body.isActive === "boolean") {
      data.isActive = body.isActive;
    }

    if (body.maintenanceTask !== undefined) {
      data.maintenanceTask =
        String(body.maintenanceTask).trim() || null;
    }

    if (body.instruction !== undefined) {
      data.instruction =
        String(body.instruction).trim() || null;
    }

    if (body.assignedToId !== undefined) {
      const assignedToId = body.assignedToId
        ? String(body.assignedToId)
        : null;

      if (assignedToId) {
        const user = await prisma.user.findFirst({
          where: {
            id: assignedToId,
            isActive: true,
          },
          select: { id: true },
        });

        if (!user) {
          return apiError(
            "Petugas tidak ditemukan atau tidak aktif.",
            404
          );
        }
      }

      data.assignedToId = assignedToId;
    }

    if (body.actionMode !== undefined) {
      if (
        !["MANUAL", "AUTOMATIC", "BOTH"].includes(
          body.actionMode
        )
      ) {
        return apiError("Mode tindakan tidak valid.");
      }

      data.actionMode = body.actionMode;
    }

    if (body.minimumValue !== undefined) {
      const value =
        body.minimumValue === null ||
        body.minimumValue === ""
          ? null
          : Number(body.minimumValue);

      if (value !== null && !Number.isFinite(value)) {
        return apiError("Batas minimum tidak valid.");
      }

      data.minimumValue = value;
    }

    if (body.maximumValue !== undefined) {
      const value =
        body.maximumValue === null ||
        body.maximumValue === ""
          ? null
          : Number(body.maximumValue);

      if (value !== null && !Number.isFinite(value)) {
        return apiError("Batas maksimum tidak valid.");
      }

      data.maximumValue = value;
    }

    if (body.scheduledAt !== undefined) {
      const date = body.scheduledAt
        ? new Date(String(body.scheduledAt))
        : null;

      if (date && Number.isNaN(date.getTime())) {
        return apiError("Tanggal jadwal tidak valid.");
      }

      data.scheduledAt = date;
      data.nextRunAt = date;
    }

    if (body.repeatIntervalMinutes !== undefined) {
      const interval =
        body.repeatIntervalMinutes === null ||
        body.repeatIntervalMinutes === ""
          ? null
          : Number(body.repeatIntervalMinutes);

      if (
        interval !== null &&
        (!Number.isInteger(interval) || interval <= 0)
      ) {
        return apiError("Interval pengulangan tidak valid.");
      }

      data.repeatIntervalMinutes = interval;
    }

    const updated = await prisma.reminderRule.update({
      where: { id },
      data: data as never,
      include: {
        pond: true,
        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      message: "Pengingat berhasil diperbarui.",
      data: updated,
    });

  } catch (error) {
    console.error("UPDATE_REMINDER_ERROR:", error);

    return apiError(
      "Gagal memperbarui pengingat.",
      500
    );
  }
}

// ======================================================
// DELETE: HAPUS / ARSIPKAN PENGINGAT
// ======================================================

export async function DELETE(
  _request: NextRequest,
  { params }: Context
) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;

    const existing = await prisma.reminderRule.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            events: true,
          },
        },
      },
    });

    if (!existing) {
      return apiError(
        "Aturan pengingat tidak ditemukan.",
        404
      );
    }

    // Riwayat event tidak boleh terhapus.
    // Karena ReminderEvent menggunakan onDelete: Restrict,
    // aturan yang memiliki histori diarsipkan secara logis.

    if (existing._count.events > 0) {
      const archived = await prisma.reminderRule.update({
        where: { id },
        data: {
          isActive: false,
        },
      });

      return NextResponse.json({
        success: true,
        archived: true,
        message:
          "Pengingat memiliki riwayat dan telah dinonaktifkan.",
        data: archived,
      });
    }

    await prisma.reminderRule.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      archived: false,
      message: "Pengingat berhasil dihapus.",
    });

  } catch (error) {
    console.error("DELETE_REMINDER_ERROR:", error);

    return apiError(
      "Gagal menghapus pengingat.",
      500
    );
  }
}
