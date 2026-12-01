
"use client";

import { useEffect, useState } from "react";

type Status =
  | "loading"
  | "enabled"
  | "disabled"
  | "denied"
  | "unsupported"
  | "error";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);

  const normalized = (base64 + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const raw = window.atob(normalized);
  const output = new Uint8Array(raw.length);

  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }

  return output;
}

async function saveSubscription(
  subscription: PushSubscription
) {
  const response = await fetch("/api/push-subscriptions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(subscription.toJSON()),
  });

  const json = await response.json().catch(() => null);

  if (!response.ok || !json?.success) {
    throw new Error(
      json?.message || "Gagal menyimpan subscription."
    );
  }
}

export default function PushNotificationManager() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setStatus("unsupported");
      return;
    }

    let cancelled = false;

    async function initialize() {
      const registration =
        await navigator.serviceWorker.register("/sw.js");

      const subscription =
        await registration.pushManager.getSubscription();

      if (cancelled) return;

      if (
        Notification.permission === "granted" &&
        subscription
      ) {
        await saveSubscription(subscription);

        if (!cancelled) setStatus("enabled");
        return;
      }

      if (!cancelled) {
        setStatus(
          Notification.permission === "denied"
            ? "denied"
            : "disabled"
        );
      }
    }

    void initialize().catch((error) => {
      console.error("PUSH_INITIALIZATION", error);

      if (!cancelled) {
        setStatus("error");
        setMessage(
          "Gagal menyiapkan notifikasi browser."
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  async function enableNotifications() {
    setBusy(true);
    setMessage("");

    try {
      const publicKey =
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

      if (!publicKey) {
        throw new Error("VAPID public key belum tersedia.");
      }

      const permission =
        await Notification.requestPermission();

      if (permission !== "granted") {
        setStatus("denied");
        setMessage(
          "Izin notifikasi belum diberikan melalui browser."
        );
        return;
      }

      const registration =
        await navigator.serviceWorker.ready;

      let subscription =
        await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription =
          await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey:
              urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
          });
      }

      await saveSubscription(subscription);

      setStatus("enabled");
      setMessage("Notifikasi berhasil diaktifkan.");
    } catch (error) {
      console.error("ENABLE_PUSH", error);

      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Gagal mengaktifkan notifikasi."
      );
    } finally {
      setBusy(false);
    }
  }

  async function disableNotifications() {
    setBusy(true);
    setMessage("");

    try {
      const registration =
        await navigator.serviceWorker.ready;

      const subscription =
        await registration.pushManager.getSubscription();

      if (subscription) {
        const response = await fetch(
          "/api/push-subscriptions",
          {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              endpoint: subscription.endpoint,
            }),
          }
        );

        const json = await response.json().catch(() => null);

        if (!response.ok || !json?.success) {
          throw new Error(
            json?.message || "Gagal menghapus subscription."
          );
        }

        await subscription.unsubscribe();
      }

      setStatus("disabled");
      setMessage("Notifikasi berhasil dinonaktifkan.");
    } catch (error) {
      console.error("DISABLE_PUSH", error);

      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Gagal menonaktifkan notifikasi."
      );
    } finally {
      setBusy(false);
    }
  }

  if (status === "unsupported") return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-800">
          Notifikasi SMART-POND
        </p>

        <p className="mt-1 text-xs text-slate-500">
          {status === "enabled"
            ? "Notifikasi browser aktif."
            : status === "denied"
              ? "Izin notifikasi diblokir oleh browser."
              : status === "loading"
                ? "Memeriksa status notifikasi..."
                : "Aktifkan notifikasi agar pengingat dapat diterima di perangkat."}
        </p>

        {message && (
          <p className="mt-2 text-xs text-slate-600" role="status">
            {message}
          </p>
        )}
      </div>

      {status === "enabled" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void disableNotifications()}
          className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          {busy ? "Memproses..." : "Nonaktifkan"}
        </button>
      ) : (
        <button
          type="button"
          disabled={busy || status === "loading" || status === "denied"}
          onClick={() => void enableNotifications()}
          className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? "Memproses..." : "Aktifkan Notifikasi"}
        </button>
      )}
    </div>
  );
}
