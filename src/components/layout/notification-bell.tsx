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
    let active = true;
    let inFlight = false;
    let activeController: AbortController | null = null;

    const refreshVisible = async () => {
      if (!active || inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      const controller = new AbortController();
      activeController = controller;
      try {
        await refresh(controller.signal);
      } finally {
        if (activeController === controller) activeController = null;
        inFlight = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshVisible();
    };

    void refreshVisible();
    const timer = window.setInterval(() => void refreshVisible(), 30_000);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      activeController?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refresh]);

  return (
    <Link
      href="/notifications"
      className="
        relative flex h-9 w-9 shrink-0 items-center justify-center
        rounded-full p-2 text-slate-700 transition hover:bg-slate-50
        lg:inline-block lg:h-auto lg:w-auto lg:rounded-lg
        lg:p-2 lg:align-middle
      "
      title={unreadCount > 0 ? `${unreadCount} notifikasi belum dibaca` : "Notifikasi"}
      aria-label={unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : "Notifikasi"}
    >
      <Bell className="h-[21px] w-[21px] lg:h-5 lg:w-5" strokeWidth={1.8} />

      {/* Mobile uses the small red dot shown in the reference design. */}
      {unreadCount > 0 && (
        <span className="absolute right-[6px] top-[6px] h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500 lg:hidden" />
      )}

      {/* Desktop keeps the previous unread-count badge. */}
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 hidden min-h-[17px] min-w-[17px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold leading-none text-white lg:flex">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
