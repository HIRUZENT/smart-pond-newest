"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";

const CREATED_KEY = "smartpond:user-created";
const UPDATED_KEY = "smartpond:user-updated";

type ToastState = {
  type: "created" | "updated";
  name: string;
};

export default function UserCreatedToast() {
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    try {
      const createdName = window.sessionStorage.getItem(CREATED_KEY);
      const updatedName = window.sessionStorage.getItem(UPDATED_KEY);

      if (createdName) {
        window.sessionStorage.removeItem(CREATED_KEY);
        setToast({ type: "created", name: createdName });
      } else if (updatedName) {
        window.sessionStorage.removeItem(UPDATED_KEY);
        setToast({ type: "updated", name: updatedName });
      }
    } catch {
      // Abaikan jika sessionStorage tidak tersedia.
    }
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timeoutId = window.setTimeout(() => {
      setToast(null);
    }, 5000);

    return () => window.clearTimeout(timeoutId);
  }, [toast]);

  if (!toast) return null;

  const isCreated = toast.type === "created";

  return (
    <div
      role="status"
      aria-live="polite"
      className="
        fixed right-5 top-5 z-[100]
        w-[calc(100vw-2.5rem)] max-w-[408px]
        rounded-2xl border border-emerald-200
        bg-white p-4
        shadow-[0_8px_24px_rgba(15,23,42,0.18)]
      "
    >
      <div className="flex items-start gap-3">
        <span className="
          mt-0.5 flex h-9 w-9 shrink-0
          items-center justify-center rounded-full
          bg-emerald-100 text-emerald-700
        ">
          <Check size={20} strokeWidth={2.5} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[13px] font-semibold text-slate-900">
              {isCreated
                ? "Akun berhasil dibuat"
                : "Perubahan akun berhasil disimpan"}
            </p>

            <span className="shrink-0 pt-0.5 text-[10px] text-slate-400">
              Baru saja
            </span>
          </div>

          <p className="mt-1 text-[12px] leading-[18px] text-slate-600">
            {isCreated ? (
              <>
                Akun{" "}
                <strong className="font-semibold text-slate-800">
                  &quot;{toast.name}&quot;
                </strong>{" "}
                berhasil ditambahkan ke daftar pengguna.
              </>
            ) : (
              <>
                Perubahan pada akun{" "}
                <strong className="font-semibold text-slate-800">
                  &quot;{toast.name}&quot;
                </strong>{" "}
                berhasil disimpan.
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setToast(null)}
          aria-label="Tutup notifikasi"
          className="
            -mr-1 -mt-1 flex h-6 w-6 shrink-0
            items-center justify-center rounded-full
            text-slate-400 transition hover:bg-slate-100
            hover:text-slate-700
          "
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
