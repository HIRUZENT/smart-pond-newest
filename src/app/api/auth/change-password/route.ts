
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  changePasswordSchema,
} from "@/lib/auth/validation";
import {
  getAuthContext,
} from "@/lib/auth/session";
import {
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";



export async function POST(request: NextRequest) {
  try {
    const context = await getAuthContext();

    if (!context) {
      return NextResponse.json(
        { success: false, message: "Silakan login terlebih dahulu" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validation = changePasswordSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Data password tidak valid",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const {
      currentPassword,
      newPassword,
      logoutOthers,
    } = validation.data;

    const user = await prisma.user.findUnique({
      where: { id: context.user.id },
      select: {
        id: true,
        passwordHash: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Pengguna tidak ditemukan" },
        { status: 404 }
      );
    }

    const valid = await verifyPassword(
      currentPassword,
      user.passwordHash
    );

    if (!valid) {
      return NextResponse.json(
        { success: false, message: "Password saat ini salah" },
        { status: 400 }
      );
    }

    if (await verifyPassword(newPassword, user.passwordHash)) {
      return NextResponse.json(
        {
          success: false,
          message: "Password baru harus berbeda dari password lama",
        },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          mustChangePassword: false,
        },
      });

      if (logoutOthers) {
        await tx.userSession.updateMany({
          where: {
            userId: user.id,
            id: { not: context.sessionId },
            revokedAt: null,
          },
          data: {
            revokedAt: new Date(),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "CHANGE_PASSWORD",
          entityType: "USER",
          entityId: user.id,
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Password berhasil diperbarui",
    });
  } catch (error) {
    console.error("CHANGE_PASSWORD_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal memperbarui password",
      },
      { status: 500 }
    );
  }
}
