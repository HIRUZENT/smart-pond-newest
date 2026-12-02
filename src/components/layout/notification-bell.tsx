"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";

type ResponseBody = { success?: boolean; data?: unknown[] };

export default function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/notifications?unread=true", {
        cache: "no-store",
        signal,
      });
      if (!response.ok) return;
      const json = await response.json() as ResponseBody;
      if (json.success && Array.isArray(json.data)) setUnreadCount(json.data.length);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("NOTIFICATION_UNREAD_COUNT_ERROR", error);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = window.setInterval(() => void refresh(), 10_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [refresh]);

  return (
    <Link
      href="/notifications"
      className="relative rounded-lg p-2 text-slate-700 transition hover:bg-slate-50"
      title={unreadCount > 0 ? `${unreadCount} notifikasi belum dibaca` : "Notifikasi"}
      aria-label={unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : "Notifikasi"}
    >
      <Bell size={20} strokeWidth={1.8} />
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex min-h-[17px] min-w-[17px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold leading-none text-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
