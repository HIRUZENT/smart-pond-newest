
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

// Memastikan API menggunakan Node.js Runtime karena menggunakan node:crypto.
export const runtime = "nodejs";

type JsonObject = Record<string, unknown>;

type PushSubscriptionBody = {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
};

// Validasi object JSON.
function isObject(value: unknown): value is JsonObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

// Menghasilkan SHA-256 hash dari endpoint.
function hashEndpoint(endpoint: string): string {
  return createHash("sha256")
    .update(endpoint)
    .digest("hex");
}

// Validasi dan normalisasi endpoint.
function normalizeEndpoint(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 4096
  ) {
    return null;
  }

  try {
    const url = new URL(value.trim());

    // Web Push wajib menggunakan HTTPS.
    if (
      url.protocol !== "https:" ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

// Validasi key subscription.
function isValidPushKey(
  value: unknown,
  expectedLength: number
): value is string {
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    return false;
  }

  try {
    const decoded = Buffer.from(value, "base64url");

    return decoded.length === expectedLength;
  } catch {
    return false;
  }
}

// Validasi payload subscription.
function validateSubscription(
  body: unknown
): PushSubscriptionBody | null {
  if (!isObject(body)) {
    return null;
  }

  if (!isObject(body.keys)) {
    return null;
  }

  const endpoint = normalizeEndpoint(body.endpoint);

  const p256dh = body.keys.p256dh;
  const auth = body.keys.auth;

  if (
    !endpoint ||
    !isValidPushKey(p256dh, 65) ||
    !isValidPushKey(auth, 16)
  ) {
    return null;
  }

  return {
    endpoint,
    keys: {
      p256dh,
      auth,
    },
  };
}

// =====================================================
// POST: Menyimpan atau memperbarui subscription.
// =====================================================

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) {
    return auth.response;
  }

  const body: unknown = await request
    .json()
    .catch(() => null);

  const subscription = validateSubscription(body);

  if (!subscription) {
    return apiError(
      "Data subscription tidak valid atau tidak lengkap.",
      400
    );
  }

  const { endpoint, keys } = subscription;

  const endpointHash = hashEndpoint(endpoint);

  try {
    const data = await prisma.pushSubscription.upsert({
      where: {
        endpointHash,
      },

      create: {
        userId: auth.context.user.id,
        endpoint,
        endpointHash,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: request.headers.get("user-agent"),
      },

      update: {
        // Subscription yang sama akan dimiliki akun
        // yang sedang melakukan registrasi.
        userId: auth.context.user.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: request.headers.get("user-agent"),
      },

      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Subscription berhasil disimpan.",
        data,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    console.error(
      "SAVE_PUSH_SUBSCRIPTION:",
      error
    );

    return apiError(
      "Gagal menyimpan subscription perangkat.",
      500
    );
  }
}

// =====================================================
// DELETE: Menghapus subscription perangkat pengguna.
// =====================================================

export async function DELETE(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) {
    return auth.response;
  }

  const body: unknown = await request
    .json()
    .catch(() => null);

  if (!isObject(body)) {
    return apiError("Data permintaan tidak valid.", 400);
  }

  const endpoint = normalizeEndpoint(body.endpoint);

  if (!endpoint) {
    return apiError(
      "Endpoint subscription tidak valid.",
      400
    );
  }

  const endpointHash = hashEndpoint(endpoint);

  try {
    const result = await prisma.pushSubscription.deleteMany({
      where: {
        endpointHash,
        userId: auth.context.user.id,
      },
    });

    return NextResponse.json({
      success: true,
      message: result.count > 0
        ? "Subscription berhasil dihapus."
        : "Subscription tidak ditemukan.",
      deleted: result.count,
    });
  } catch (error) {
    console.error(
      "DELETE_PUSH_SUBSCRIPTION:",
      error
    );

    return apiError(
      "Gagal menghapus subscription perangkat.",
      500
    );
  }
}
