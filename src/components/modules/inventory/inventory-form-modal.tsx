"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, AlertTriangle, Check, Info, X } from "lucide-react";
import { notifyApp } from "@/lib/app-toast";

export type InventoryFormItem = {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  minimumStock: number;
  status: "AMAN" | "STOK_RENDAH" | "HABIS";
  movementCount: number;
};

type Props = {
  item: InventoryFormItem | null;
  onClose: () => void;
  onSaved: (name: string) => void;
};

type ApiResponse = {
  success?: boolean;
  message?: string;
};

export default function InventoryFormModal({ item, onClose, onSaved }: Props) {
  const [name, setName] = useState(item?.name ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "");
  const [minimumStock, setMinimumStock] = useState(
    item ? String(item.minimumStock) : "0",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmUnitChangeOpen, setConfirmUnitChangeOpen] = useState(false);

  async function saveItem(confirmUnitChange: boolean) {
    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();
    const minimum = Number(minimumStock);

    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        item ? `/api/inventory/${item.id}` : "/api/inventory",
        {
          method: item ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            unit: trimmedUnit,
            minimumStock: minimum,
            ...(confirmUnitChange ? { confirmUnitChange: true } : {}),
          }),
        },
      );
      const json = (await response.json()) as ApiResponse;
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menyimpan barang.");
      }
      notifyApp({
        type: "success",
        title: item ? "Barang berhasil diperbarui" : "Barang berhasil ditambahkan",
        message: `Data ${trimmedName} berhasil disimpan.`,
      });
      onSaved(trimmedName);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Gagal menyimpan barang.";
      setError(message);
      notifyApp({ type: "error", title: "Barang gagal disimpan", message });
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();
    const minimum = Number(minimumStock);

    if (!trimmedName || !trimmedUnit) {
      setError("Nama barang dan satuan wajib diisi.");
      return;
    }
    if (!Number.isFinite(minimum) || minimum < 0) {
      setError("Batas minimum harus berupa angka nol atau lebih.");
      return;
    }

    if (item && trimmedUnit !== item.unit && (item.movementCount > 0 || item.currentStock > 0)) {
      setConfirmUnitChangeOpen(true);
      return;
    }

    await saveItem(false);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/35 px-4 py-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="my-auto w-full max-w-[520px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        aria-labelledby="inventory-modal-title"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2
              id="inventory-modal-title"
              className="text-xl font-bold tracking-tight text-slate-900"
            >
              {item ? "Edit Barang" : "Tambah Barang"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Perbarui informasi identitas katalog komoditas persediaan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Tutup formulir"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Nama Barang <span className="text-red-500">*</span>
            </span>
            <input
              autoFocus
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Pakan Pelet A"
              className="h-[43px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Satuan <span className="text-red-500">*</span>
            </span>
            <input
              required
              maxLength={30}
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              placeholder="Contoh: kg, Liter, Botol"
              className="h-[43px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Batas Minimum <span className="text-red-500">*</span>
            </span>
            <input
              required
              type="number"
              min="0"
              step="0.001"
              value={minimumStock}
              onChange={(event) => setMinimumStock(event.target.value)}
              className="h-[43px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>

          {item && unit.trim() !== item.unit && (item.movementCount > 0 || item.currentStock > 0) && (
            <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <p>
                Barang ini memiliki {item.movementCount} riwayat mutasi. Sistem
                menyimpan satuan pada setiap histori dan tidak melakukan
                konversi kuantitas secara otomatis.
              </p>
            </div>
          )}

          <div className="flex gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-xs leading-5 text-blue-800">
            <Info size={16} className="mt-0.5 shrink-0" />
            <p>
              Stok awal dan perubahan stok dicatat melalui <strong>Pencatatan Aktivitas</strong> (barang masuk/keluar), bukan
              di formulir ini.
              {item && (
                <Link
                  href={`/activities/new?itemId=${encodeURIComponent(item.id)}&direction=IN`}
                  className="mt-2 inline-flex items-center gap-1 font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900"
                >
                  Buka Pencatatan Aktivitas untuk barang ini
                </Link>
              )}
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Check size={15} />
            {saving ? "Menyimpan..." : item ? "Simpan Perubahan" : "Simpan Barang"}
          </button>
        </div>
      </form>

      {confirmUnitChangeOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/45 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="inventory-unit-confirm-title" className="w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <AlertTriangle size={22} />
            </div>
            <h2 id="inventory-unit-confirm-title" className="text-lg font-bold text-slate-900">Konfirmasi perubahan satuan</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Barang ini sudah memiliki riwayat mutasi. Perubahan satuan tidak mengonversi angka saldo maupun histori secara otomatis. Pastikan penyesuaian sudah dilakukan melalui Pencatatan Aktivitas. Lanjutkan perubahan satuan?
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => setConfirmUnitChangeOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50">Batal</button>
              <button type="button" disabled={saving} onClick={() => { setConfirmUnitChangeOpen(false); void saveItem(true); }} className="rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50">
                {saving ? "Menyimpan..." : "Ya, Lanjutkan"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
