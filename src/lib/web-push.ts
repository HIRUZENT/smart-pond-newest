import * as webpush from "web-push";

import { prisma } from "@/lib/prisma";

export type WebPushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
};

type PushSendResult = {
  success: boolean;
};

const MAX_PUSH_ATTEMPTS = 2;

// =====================================================
// 1. KONFIGURASI VAPID
// =====================================================

function configureWebPush(): boolean {
  const publicKey =
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();

  const privateKey =
    process.env.VAPID_PRIVATE_KEY?.trim();

  const subject =
    process.env.VAPID_SUBJECT?.trim();

  if (!publicKey || !privateKey || !subject) {
    console.error(
      "WEB_PUSH_CONFIG_ERROR: VAPID environment variables belum lengkap.",
      {
        hasPublicKey: Boolean(publicKey),
        hasPrivateKey: Boolean(privateKey),
        hasSubject: Boolean(subject),
      }
    );

    return false;
  }

  if (
    !subject.startsWith("mailto:") &&
    !subject.startsWith("https://")
  ) {
    console.error(
      "WEB_PUSH_CONFIG_ERROR: VAPID_SUBJECT harus berupa mailto: atau HTTPS URL."
    );

    return false;
  }

  try {
    webpush.setVapidDetails(
      subject,
      publicKey,
      privateKey
    );

    return true;
  } catch (error) {
    console.error(
      "WEB_PUSH_VAPID_ERROR:",
      error
    );

    return false;
  }
}

// =====================================================
// 2. MENGAMBIL HTTP STATUS DARI ERROR
// =====================================================

function getPushStatusCode(
  error: unknown
): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number"
  ) {
    return error.statusCode;
  }

  return undefined;
}

function getPushErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 500);
  return String(error).slice(0, 500);
}

// =====================================================
// 3. MENUNGGU SEBELUM RETRY
// =====================================================

function delay(
  milliseconds: number
): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

// =====================================================
// 4. MENGHAPUS SUBSCRIPTION KEDALUWARSA
// =====================================================

async function removeExpiredSubscription(
  subscriptionId: string
): Promise<void> {
  try {
    await prisma.pushSubscription.deleteMany({
      where: {
        id: subscriptionId,
      },
    });

    console.info(
      "WEB_PUSH_EXPIRED_SUBSCRIPTION_REMOVED:",
      subscriptionId
    );

  } catch (error) {
    console.error(
      "REMOVE_EXPIRED_SUBSCRIPTION_ERROR:",
      error
    );
  }
}

// =====================================================
// 5. MENENTUKAN APAKAH ERROR BISA DI-RETRY
// =====================================================

function isRetryableError(
  statusCode: number | undefined
): boolean {
  // Error jaringan yang tidak memiliki HTTP status.
  if (statusCode === undefined) {
    return true;
  }

  // Request timeout.
  if (statusCode === 408) {
    return true;
  }

  // Too many requests.
  if (statusCode === 429) {
    return true;
  }

  // Server error.
  if (statusCode >= 500 && statusCode <= 599) {
    return true;
  }

  return false;
}

// =====================================================
// 6. MENGIRIM PUSH KE SATU SUBSCRIPTION
// =====================================================

async function sendPushToSubscription(
  subscription: {
    id: string;
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  },
  payload: WebPushPayload
): Promise<PushSendResult> {

  for (
    let attempt = 1;
    attempt <= MAX_PUSH_ATTEMPTS;
    attempt++
  ) {
    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,

          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },

        JSON.stringify(payload),

        {
          TTL: 3600,
          urgency: "high",
        }
      );

      console.info(
        "WEB_PUSH_DELIVERED:",
        {
          subscriptionId: subscription.id,
          userId: subscription.userId,
          attempt,
        }
      );

      return {
        success: true,
      };

    } catch (error: unknown) {
      const statusCode =
        getPushStatusCode(error);

      // ---------------------------------------
      // SUBSCRIPTION SUDAH KEDALUWARSA
      // ---------------------------------------

      if (
        statusCode === 404 ||
        statusCode === 410
      ) {
        console.warn(
          "WEB_PUSH_SUBSCRIPTION_EXPIRED:",
          {
            subscriptionId: subscription.id,
            userId: subscription.userId,
            statusCode,
          }
        );

        await removeExpiredSubscription(
          subscription.id
        );

        return {
          success: false,
        };
      }

      // ---------------------------------------
      // RETRY ERROR SEMENTARA
      // ---------------------------------------

      const canRetry =
        isRetryableError(statusCode);

      if (
        canRetry &&
        attempt < MAX_PUSH_ATTEMPTS
      ) {
        console.warn(
          "WEB_PUSH_RETRY:",
          {
            subscriptionId: subscription.id,
            userId: subscription.userId,
            statusCode,
            attempt,
          }
        );

        await delay(300 * attempt);

        continue;
      }

      // ---------------------------------------
      // KEGAGALAN FINAL
      // ---------------------------------------

      console.error(
        "WEB_PUSH_SEND_ERROR:",
        {
          subscriptionId: subscription.id,
          userId: subscription.userId,
          statusCode,
          error: getPushErrorMessage(error),
          attempt,
        }
      );

      return {
        success: false,
      };
    }
  }

  return {
    success: false,
  };
}

// =====================================================
// 7. MENGIRIM WEB PUSH KE BANYAK USER
// =====================================================

export async function sendPushToUsers(
  userIds: string[],
  payload: WebPushPayload
): Promise<{
  sent: number;
  failed: number;
}> {

  // ---------------------------------------
  // NORMALISASI USER ID
  // ---------------------------------------

  const uniqueUserIds = [
    ...new Set(
      userIds.filter(
        (id) =>
          typeof id === "string" &&
          id.trim().length > 0
      )
    ),
  ];

  if (!uniqueUserIds.length) {
    return {
      sent: 0,
      failed: 0,
    };
  }

  // ---------------------------------------
  // VALIDASI VAPID
  // ---------------------------------------

  if (!configureWebPush()) {
    console.error(
      "WEB_PUSH_ABORTED: Konfigurasi VAPID tidak tersedia."
    );

    return {
      sent: 0,
      failed: uniqueUserIds.length,
    };
  }

  try {
    // -------------------------------------
    // AMBIL SUBSCRIPTION PENERIMA
    // -------------------------------------

    const subscriptions =
      await prisma.pushSubscription.findMany({
        where: {
          userId: {
            in: uniqueUserIds,
          },
        },

        select: {
          id: true,
          userId: true,
          endpoint: true,
          p256dh: true,
          auth: true,
        },
      });

    // -------------------------------------
    // HITUNG USER TANPA SUBSCRIPTION
    // -------------------------------------

    const usersWithSubscriptions = new Set(
      subscriptions.map(
        (subscription) => subscription.userId
      )
    );

    const usersWithoutSubscription =
      uniqueUserIds.filter(
        (userId) =>
          !usersWithSubscriptions.has(userId)
      );

    if (usersWithoutSubscription.length > 0) {
      console.warn(
        "WEB_PUSH_NO_SUBSCRIPTION:",
        {
          userIds: usersWithoutSubscription,
        }
      );
    }

    // -------------------------------------
    // JIKA TIDAK ADA SUBSCRIPTION
    // -------------------------------------

    if (!subscriptions.length) {
      console.info(
        "WEB_PUSH_SUMMARY:",
        {
          totalUsers: uniqueUserIds.length,
          totalSubscriptions: 0,
          sent: 0,
          failed: uniqueUserIds.length,
        }
      );

      return {
        sent: 0,
        failed: uniqueUserIds.length,
      };
    }

    // -------------------------------------
    // KIRIM KE SELURUH PERANGKAT
    // -------------------------------------

    const results: PushSendResult[] =
      await Promise.all(
        subscriptions.map(
          async (subscription) =>
            sendPushToSubscription(
              subscription,
              payload
            )
        )
      );

    // -------------------------------------
    // HITUNG HASIL PENGIRIMAN
    // -------------------------------------

    const sent = results.filter(
      (result) => result.success
    ).length;

    const failedSubscriptions =
      results.length - sent;

    const failed =
      failedSubscriptions +
      usersWithoutSubscription.length;

    // -------------------------------------
    // LOG RINGKASAN
    // -------------------------------------

    console.info(
      "WEB_PUSH_SUMMARY:",
      {
        totalUsers: uniqueUserIds.length,

        totalSubscriptions: subscriptions.length,

        usersWithoutSubscription:
          usersWithoutSubscription.length,

        sent,

        failed,
      }
    );

    return {
      sent,
      failed,
    };

  } catch (error) {
    console.error(
      "WEB_PUSH_DISPATCH_ERROR:",
      error
    );

    throw error;
  }
}