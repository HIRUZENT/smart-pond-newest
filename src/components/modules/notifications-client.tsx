"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, ClipboardEdit, ExternalLink } from "lucide-react";

type NotificationRow = {
  id: string;
  createdAt: string;
  readAt: string | null;
  event: {
    id: string;
    triggerType: string;
    reason: string;
    pond: { id: string; name: string } | null;
    rule: { name: string };
    activity: { id: string } | null;
    triggerConditionSnapshot?: unknown;
  };
};
type NotificationsResponse = { success: boolean; message?: string; data: NotificationRow[] };

async function fetchNotifications(): Promise<NotificationRow[]> {
  const response = await fetch("/api/notifications", { cache: "no-store" });
  const json = (await response.json()) as NotificationsResponse;
  if (!response.ok || !json.success) throw new Error(json.message || "Gagal memuat notifikasi");
  return Array.isArray(json.data) ? json.data : [];
}

export default function NotificationsClient() {
  const router = useRouter();
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setRows(await fetchNotifications());
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat notifikasi");
    }
  }, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;

    const refresh = async () => {
      if (!active || inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        const data = await fetchNotifications();
        if (active) {
          setRows(data);
          setError("");
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Gagal memuat notifikasi");
        }
      } finally {
        inFlight = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };

    void refresh();
    // Inbox tetap diperbarui otomatis, tetapi tidak polling saat tab tersembunyi.
    const interval = window.setInterval(() => void refresh(), 30_000);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  async function markRead(id: string) {
    const response = await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    const json = await response.json() as { message?: string };
    if (!response.ok) throw new Error(json.message || "Gagal memperbarui notifikasi");
  }

  function isDeviceOfflineNotification(row: NotificationRow): boolean {
    const snapshot = row.event.triggerConditionSnapshot;
    return Boolean(
      snapshot &&
      typeof snapshot === "object" &&
      "kind" in snapshot &&
      (snapshot as { kind?: unknown }).kind === "DEVICE_OFFLINE"
    );
  }

  async function openFollowUp(row: NotificationRow) {
    try {
      if (!row.readAt) await markRead(row.id);
      if (isDeviceOfflineNotification(row)) {
        router.push(row.event.pond?.id ? `/ponds/${row.event.pond.id}` : "/ponds");
      } else if (row.event.activity?.id) {
        router.push(`/activities/new?activityId=${encodeURIComponent(row.event.activity.id)}`);
      } else {
        router.push(`/activities/new?reminderEventId=${encodeURIComponent(row.event.id)}`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal membuka tindak lanjut");
    }
  }

  async function markOnlyRead(id: string) {
    try { await markRead(id); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Gagal memperbarui notifikasi"); }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Notifikasi</h1>
        <p className="mt-1 text-sm text-slate-500">Buka tindak lanjut untuk mencatat aktivitas manual atau melihat hasil eksekusi Auto-Feeder.</p>
      </div>
      {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="space-y-2">
        {rows.map((row) => (
          <article key={row.id} className={`rounded-xl border bg-white p-4 ${row.readAt ? "border-slate-200" : "border-blue-200 bg-blue-50/30"}`}>
            <div className="flex items-start gap-3">
              <Bell className="mt-1 shrink-0 text-blue-600" size={18} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="text-sm text-slate-900">{row.event.rule.name}</b>
                  <span className="text-xs text-slate-400">{new Date(row.createdAt).toLocaleString("id-ID")}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{row.event.reason}</p>
                <p className="mt-1 text-xs text-slate-400">{row.event.pond?.name ?? "Persediaan umum"}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => void openFollowUp(row)} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"><ClipboardEdit size={14} /> {isDeviceOfflineNotification(row) ? "Lihat Kolam" : row.event.activity ? "Lihat Aktivitas" : "Tindak Lanjut"} <ExternalLink size={12} /></button>
                  {!row.readAt && <button onClick={() => void markOnlyRead(row.id)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"><Check size={14} /> Tandai dibaca</button>}
                </div>
              </div>
            </div>
          </article>
        ))}
        {rows.length === 0 && <div className="rounded-xl border border-dashed bg-white p-10 text-center text-sm text-slate-400">Belum ada notifikasi.</div>}
      </div>
    </div>
  );
}
