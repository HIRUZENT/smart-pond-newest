
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "smartpond_session";

const SESSION_TTL_DAYS = Math.max(
  1,
  Number(process.env.AUTH_SESSION_TTL_DAYS ?? 7)
);

export function hashSessionToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}

export async function createSession(
  userId: string,
  request?: Request
) {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);

  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  const ipAddress =
    request?.headers
      .get("x-forwarded-for")
      ?.split(",")[0]
      ?.trim() ?? null;

  const userAgent = request?.headers.get("user-agent") ?? null;

  await prisma.$transaction(async (tx) => {
    await tx.userSession.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        lastUsedAt: now,
        ipAddress,
        userAgent,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: { lastLoginAt: now },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "LOGIN",
        entityType: "USER_SESSION",
      },
    });
  });

  return { token, expiresAt };
}

export async function setSessionCookie(
  token: string,
  expiresAt: Date
) {
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();

  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getAuthContext() {
  const cookieStore = await cookies();

  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const tokenHash = hashSessionToken(token);

  const session = await prisma.userSession.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  const invalid =
    session.revokedAt !== null ||
    session.expiresAt.getTime() <= Date.now() ||
    !session.user.isActive;

  if (invalid) {
    if (!session.revokedAt) {
      await prisma.userSession.updateMany({
        where: {
          id: session.id,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
    }

    return null;
  }

  return {
    sessionId: session.id,
    user: session.user,
  };
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();

  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    const tokenHash = hashSessionToken(token);

    await prisma.userSession.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  await clearSessionCookie();
}

export async function revokeAllUserSessions(userId: string) {
  await prisma.userSession.updateMany({
    where: {
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}
