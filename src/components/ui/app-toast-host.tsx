"use client";

import { useLayoutEffect, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import type { AppToastInput, AppToastType } from "@/lib/app-toast";

type ToastItem = AppToastInput & { id: number; type: AppToastType };

const styles: Record<AppToastType, { icon: typeof CheckCircle2; accent: string; iconClass: string }> = {
  success: { icon: CheckCircle2, accent: "border-emerald-200", iconClass: "text-emerald-600" },
  error: { icon: AlertCircle, accent: "border-red-200", iconClass: "text-red-600" },
  warning: { icon: AlertTriangle, accent: "border-amber-200", iconClass: "text-amber-600" },
  info: { icon: Info, accent: "border-blue-200", iconClass: "text-blue-600" },
};

export default function AppToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useLayoutEffect(() => {
    const timers = new Map<number, number>();
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<AppToastInput>).detail;
      if (!detail?.title) return;
      const id = Date.now() + Math.floor(Math.random() * 1000);
      const item: ToastItem = { ...detail, id, type: detail.type ?? "success" };
      setItems((current) => [...current.slice(-2), item]);
      timers.set(id, window.setTimeout(() => {
        setItems((current) => current.filter((toast) => toast.id !== id));
        timers.delete(id);
      }, detail.duration ?? 4500));
    };
    window.addEventListener("smartpond:toast", onToast);
    return () => {
      window.removeEventListener("smartpond:toast", onToast);
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[120] flex w-[min(92vw,380px)] flex-col gap-2" aria-live="polite" aria-atomic="false">
      {items.map((item) => {
        const style = styles[item.type];
        const Icon = style.icon;
        return (
          <div key={item.id} role={item.type === "error" ? "alert" : "status"} className={`pointer-events-auto flex gap-3 rounded-xl border ${style.accent} bg-white p-4 shadow-xl`}>
            <Icon size={20} className={`mt-0.5 shrink-0 ${style.iconClass}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{item.title}</p>
              {item.message && <p className="mt-1 text-xs leading-5 text-slate-600">{item.message}</p>}
            </div>
            <button type="button" aria-label="Tutup notifikasi" onClick={() => setItems((current) => current.filter((toast) => toast.id !== item.id))} className="h-6 w-6 shrink-0 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={15} /></button>
          </div>
        );
      })}
    </div>
  );
}
