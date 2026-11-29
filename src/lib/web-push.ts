import * as webpush from "web-push";

import { prisma } from "@/lib/prisma";

export type WebPushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
};

type PushError = {
  statusCode?: number;
  body?: string;
};

// =====================================================
// KONFIGURASI VAPID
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
      "WEB_PUSH_CONFIG_ERROR: VAPID environment variables belum lengkap."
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
// VALIDASI STATUS ERROR WEB PUSH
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

// =====================================================
// MENGHAPUS SUBSCRIPTION KEDALUWARSA
// =====================================================

async function removeExpiredSubscription(
  subscriptionId: string
) {
  try {
    await prisma.pushSubscription.deleteMany({
      where: {
        id: subscriptionId,
      },
    });
  } catch (error) {
    console.error(
      "REMOVE_EXPIRED_SUBSCRIPTION_ERROR:",
      error
    );
  }
}

// =====================================================
// MENGIRIM PUSH NOTIFICATION KE USER
// =====================================================

export async function sendPushToUsers(
  userIds: string[],
  payload: WebPushPayload
): Promise<{
  sent: number;
  failed: number;
}> {
  const uniqueUserIds = [
    ...new Set(
      userIds.filter(
        (id) => typeof id === "string" && id.trim().length > 0
      )
    ),
  ];

  if (!uniqueUserIds.length) {
    return {
      sent: 0,
      failed: 0,
    };
  }

  // Pastikan konfigurasi VAPID tersedia.
  if (!configureWebPush()) {
    return {
      sent: 0,
      failed: 0,
    };
  }

  try {
    // Ambil subscription milik pengguna yang dituju.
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

    if (!subscriptions.length) {
      console.info(
        "WEB_PUSH: Tidak ada perangkat yang terdaftar untuk penerima."
      );

      return {
        sent: 0,
        failed: 0,
      };
    }

    // Kirim notifikasi ke seluruh perangkat penerima.
    type PushSendResult = {
      success: boolean;
    };

    const results: PushSendResult[] = await Promise.all(
      subscriptions.map(async (item): Promise<PushSendResult> => {
        try {
          await webpush.sendNotification(
            {
              endpoint: item.endpoint,
              keys: {
                p256dh: item.p256dh,
                auth: item.auth,
              },
            },
            JSON.stringify(payload),
            {
              TTL: 3600,
              urgency: "high",
            }
          );

          return {
            success: true,
          };
        } catch (error: unknown) {
          const statusCode = getPushStatusCode(error);

          console.error("WEB_PUSH_SEND_ERROR:", {
            subscriptionId: item.id,
            userId: item.userId,
            statusCode,
          });

          if (statusCode === 404 || statusCode === 410) {
            await removeExpiredSubscription(item.id);
          }

          return {
            success: false,
          };
        }
      })
    );

    const sent = results.filter(
      (result: PushSendResult) => result.success
    ).length;

    const failed = results.length - sent;

    console.info("WEB_PUSH_SUMMARY:", {
      total: results.length,
      sent,
      failed,
    });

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
