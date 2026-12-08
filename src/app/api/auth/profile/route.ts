import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { updateOwnProfileSchema } from "@/lib/auth/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isUniqueError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

/** PATCH /api/auth/profile — update the authenticated user's own profile. */
export async function PATCH(request: NextRequest) {
  try {
    const context = await getAuthContext();
    if (!context) {
      return NextResponse.json(
        { success: false, message: "Silakan login terlebih dahulu." },
        { status: 401 }
      );
    }

    if (context.user.mustChangePassword) {
      return NextResponse.json(
        { success: false, message: "Ganti password terlebih dahulu." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const validation = updateOwnProfileSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Data profil tidak valid.",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { id: context.user.id },
      select: { id: true, name: true, email: true, phone: true },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }

    const { name, email, phone } = validation.data;
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: existing.id },
        data: {
          name,
          email,
          phone: phone || null,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: existing.id,
          action: "UPDATE_OWN_PROFILE",
          entityType: "USER",
          entityId: existing.id,
          beforeData: {
            name: existing.name,
            email: existing.email,
            phone: existing.phone,
          },
          afterData: {
            name: user.name,
            email: user.email,
            phone: user.phone,
          },
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
          userAgent: request.headers.get("user-agent") ?? null,
        },
      });

      return user;
    });

    return NextResponse.json({
      success: true,
      message: "Profil berhasil diperbarui.",
      data: updated,
    });
  } catch (error) {
    if (isUniqueError(error)) {
      return NextResponse.json(
        { success: false, message: "Email sudah digunakan oleh akun lain." },
        { status: 409 }
      );
    }

    console.error("UPDATE_OWN_PROFILE_ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Gagal memperbarui profil." },
      { status: 500 }
    );
  }
}
