
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { hashPassword } from "@/lib/auth/password";
import { updateUserSchema } from "@/lib/auth/validation";



type RouteContext = {
  params: Promise<{ id: string }>;
};

function isUniqueError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

// GET /api/users/:id

export async function GET(
  _request: NextRequest,
  { params }: RouteContext
) {
  try {
    const auth = await authorizeApi(["ADMIN"]);

    if (!auth.ok) return auth.response;

    const { id } = await params;

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Pengguna tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: user,
    });
  } catch (error) {
    console.error("GET_USER_ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Gagal mengambil detail pengguna" },
      { status: 500 }
    );
  }
}

// PATCH /api/users/:id

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const auth = await authorizeApi(["ADMIN"]);

    if (!auth.ok) return auth.response;

    const { id } = await params;

    const body = await request.json();
    const validation = updateUserSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Data perubahan tidak valid",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    const existing = await prisma.user.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Pengguna tidak ditemukan" },
        { status: 404 }
      );
    }

    if (data.role === "ADMIN" && existing.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Role Admin hanya ditetapkan melalui proses administrasi awal.",
        },
        { status: 400 }
      );
    }

    // Admin tidak boleh menonaktifkan atau menurunkan
    // role akun miliknya sendiri melalui endpoint ini.

    if (
      id === auth.context.user.id &&
      (data.isActive === false || (data.role !== undefined && data.role !== "ADMIN"))
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Anda tidak dapat menonaktifkan atau mengubah role akun sendiri",
        },
        { status: 400 }
      );
    }

    const demotingLastAdmin =
      existing.role === "ADMIN" &&
      existing.isActive &&
      ((data.role !== undefined && data.role !== "ADMIN") || data.isActive === false);

    const passwordHash = data.newPassword
      ? await hashPassword(data.newPassword)
      : undefined;

    const accessChanged =
      (data.role !== undefined && data.role !== existing.role) ||
      (data.isActive !== undefined && data.isActive !== existing.isActive) ||
      Boolean(passwordHash);

    const updated = await prisma.$transaction(async (tx) => {
      if (demotingLastAdmin) {
        const activeAdminCount = await tx.user.count({
          where: {
            role: "ADMIN",
            isActive: true,
          },
        });

        if (activeAdminCount <= 1) {
          throw new Error("LAST_ACTIVE_ADMIN");
        }
      }

      const updatedUser = await tx.user.update({
        where: { id },
        data: {
          ...(data.name !== undefined && {
            name: data.name,
          }),

          ...(data.email !== undefined && {
            email: data.email,
          }),

          ...(data.phone !== undefined && {
            phone: data.phone || null,
          }),

          ...(data.role !== undefined && {
            role: data.role,
          }),

          ...(data.isActive !== undefined && {
            isActive: data.isActive,
          }),

          ...(passwordHash && {
            passwordHash,
            mustChangePassword: true,
          }),
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      // Perubahan akses langsung mencabut seluruh session
      // sehingga pengguna harus login kembali.

      if (accessChanged) {
        await tx.userSession.updateMany({
          where: {
            userId: id,
            revokedAt: null,
          },
          data: {
            revokedAt: new Date(),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "UPDATE_USER",
          entityType: "USER",
          entityId: id,
          beforeData: {
            name: existing.name,
            email: existing.email,
            role: existing.role,
            isActive: existing.isActive,
          },
          afterData: {
            name: updatedUser.name,
            email: updatedUser.email,
            role: updatedUser.role,
            isActive: updatedUser.isActive,
            passwordReset: Boolean(passwordHash),
          },
        },
      });

      return updatedUser;
    });

    return NextResponse.json({
      success: true,
      message: "Data pengguna berhasil diperbarui",
      data: updated,
    });
  } catch (error) {
    console.error("UPDATE_USER_ERROR:", error);

    if (error instanceof Error && error.message === "LAST_ACTIVE_ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Tidak dapat menonaktifkan atau menurunkan role ADMIN terakhir",
        },
        { status: 400 }
      );
    }

    if (isUniqueError(error)) {
      return NextResponse.json(
        {
          success: false,
          message: "Email sudah digunakan oleh akun lain",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { success: false, message: "Gagal memperbarui akun pengguna" },
      { status: 500 }
    );
  }
}
