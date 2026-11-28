
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { hashPassword } from "@/lib/auth/password";
import { createUserSchema } from "@/lib/auth/validation";



function isUniqueError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

// GET /api/users
// Hanya ADMIN.

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeApi(["ADMIN"]);

    if (!auth.ok) return auth.response;

    const params = request.nextUrl.searchParams;

    const search = params.get("search")?.trim() ?? "";
    const role = params.get("role");
    const active = params.get("active");

    const page = Math.max(1, Number(params.get("page") ?? 1));
    const limit = Math.min(
      100,
      Math.max(1, Number(params.get("limit") ?? 10))
    );

    if (
      role &&
      role !== "ADMIN" &&
      role !== "PENGELOLA"
    ) {
      return NextResponse.json(
        { success: false, message: "Filter role tidak valid" },
        { status: 400 }
      );
    }

    if (active && active !== "true" && active !== "false") {
      return NextResponse.json(
        { success: false, message: "Filter status tidak valid" },
        { status: 400 }
      );
    }

    const where = {
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { email: { contains: search } },
            ],
          }
        : {}),

      ...(role
        ? { role: role as "ADMIN" | "PENGELOLA" }
        : {}),

      ...(active !== null
        ? { isActive: active === "true" }
        : {}),
    };

    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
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
        },
        orderBy: {
          createdAt: "desc",
        },
        skip: (page - 1) * limit,
        take: limit,
      }),

      prisma.user.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("GET_USERS_ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Gagal mengambil daftar pengguna" },
      { status: 500 }
    );
  }
}

// POST /api/users
// Membuat akun pengguna baru.

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeApi(["ADMIN"]);

    if (!auth.ok) return auth.response;

    const body = await request.json();
    const validation = createUserSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Data pengguna tidak valid",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const data = validation.data;
    const passwordHash = await hashPassword(data.password);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone || null,
          passwordHash,
          role: data.role,
          isActive: data.isActive,
          mustChangePassword: true,
          createdById: auth.context.user.id,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: auth.context.user.id,
          action: "CREATE_USER",
          entityType: "USER",
          entityId: created.id,
          afterData: {
            name: created.name,
            email: created.email,
            role: created.role,
            isActive: created.isActive,
          },
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: "Akun pengguna berhasil dibuat",
        data: user,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE_USER_ERROR:", error);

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
      { success: false, message: "Gagal membuat akun pengguna" },
      { status: 500 }
    );
  }
}
