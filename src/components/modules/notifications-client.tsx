"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";

type NotificationRow = {
  id: string;
  createdAt: string;
  readAt: string | null;
  event: {
    rule: { name: string };
    reason: string;
    pond: { name: string } | null;
  };
};

type NotificationsResponse = {
  success: boolean;
  message?: string;
  data: NotificationRow[];
};

async function fetchNotifications(): Promise<NotificationRow[]> {
  const response = await fetch("/api/notifications", { cache: "no-store" });
  const json = (await response.json()) as NotificationsResponse;
  if (!response.ok || !json.success) {
    throw new Error(json.message || "Gagal memuat notifikasi");
  }
  return Array.isArray(json.data) ? json.data : [];
}

export default function NotificationsClient() {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setRows(await fetchNotifications());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat notifikasi");
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchNotifications()
      .then((data) => {
        if (active) setRows(data);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : "Gagal memuat notifikasi");
      });
    return () => {
      active = false;
    };
  }, []);

  async function markRead(id: string) {
    try {
      const response = await fetch(`/api/notifications/${id}`, { method: "PATCH" });
      const json = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(json.message || "Gagal memperbarui notifikasi");
        return;
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memperbarui notifikasi");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Notifikasi</h1>
        <p className="mt-1 text-sm text-slate-500">Notifikasi yang ditujukan kepada akun yang sedang login.</p>
      </div>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.id} className="flex items-start gap-3 rounded-xl border bg-white p-4">
            <Bell className="mt-1 text-blue-600" size={18} />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-3">
                <b className="text-sm">{row.event.rule.name}</b>
                <span className="text-xs text-slate-400">{new Date(row.createdAt).toLocaleString("id-ID")}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{row.event.reason}</p>
              <p className="mt-1 text-xs text-slate-400">{row.event.pond?.name ?? "Semua kolam"}</p>
            </div>
            {!row.readAt && (
              <button onClick={() => void markRead(row.id)} className="rounded-lg border p-2 text-blue-600" title="Tandai dibaca">
                <Check size={16} />
              </button>
            )}
          </div>
        ))}
        {rows.length === 0 && (
          <div className="rounded-xl border border-dashed bg-white p-10 text-center text-sm text-slate-400">
            Belum ada notifikasi.
          </div>
        )}
      </div>
    </div>
  );
}
