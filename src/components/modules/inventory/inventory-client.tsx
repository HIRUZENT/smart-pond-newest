"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  Package,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import InventoryFormModal, {
  type InventoryFormItem,
} from "@/components/modules/inventory/inventory-form-modal";
import InventoryStatusBadge from "@/components/modules/inventory/inventory-status-badge";
import {
  formatInventoryQuantity,
  type InventoryStatus,
  type InventoryStatusFilter,
} from "@/lib/inventory";

type InventoryRow = InventoryFormItem;

type InventoryListResponse = {
  success?: boolean;
  message?: string;
  data?: InventoryRow[];
  counts?: Record<"ALL" | InventoryStatus, number>;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type ToastState = { title: string; description: string };

const TABS: { value: InventoryStatusFilter; label: string }[] = [
  { value: "ALL", label: "Semua" },
  { value: "AMAN", label: "Aman" },
  { value: "STOK_RENDAH", label: "Stok Rendah" },
  { value: "HABIS", label: "Habis" },
];

export default function InventoryClient({
  canManage,
}: {
  canManage: boolean;
}) {
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [counts, setCounts] = useState<Record<"ALL" | InventoryStatus, number>>({
    ALL: 0,
    AMAN: 0,
    STOK_RENDAH: 0,
    HABIS: 0,
  });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InventoryStatusFilter>("ALL");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalItem, setModalItem] = useState<InventoryFormItem | null | undefined>(
    undefined,
  );
  const [toast, setToast] = useState<ToastState | null>(null);

  const loadInventory = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      search,
      status,
      page: String(page),
      limit: "6",
    });
    try {
      const response = await fetch(`/api/inventory?${params.toString()}`, {
        cache: "no-store",
        signal,
      });
      const json = (await response.json()) as InventoryListResponse;
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal memuat daftar persediaan.");
      }
      setRows(json.data ?? []);
      setCounts(json.counts ?? {
        ALL: 0,
        AMAN: 0,
        STOK_RENDAH: 0,
        HABIS: 0,
      });
      setTotal(json.meta?.total ?? 0);
      setTotalPages(json.meta?.totalPages ?? 1);
      if (json.meta?.page && json.meta.page !== page) setPage(json.meta.page);
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") return;
      setError(
        caught instanceof Error
          ? caught.message
          : "Terjadi kesalahan saat memuat persediaan.",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        return loadInventory(controller.signal);
      }
    });
    return () => controller.abort();
  }, [loadInventory]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function handleSaved(name: string) {
    setModalItem(undefined);
    setToast({
      title: "Barang berhasil disimpan",
      description: `Komoditas "${name}" telah masuk ke daftar persediaan barang.`,
    });
    setPage(1);
    void loadInventory();
  }

  const firstItem = total === 0 ? 0 : (page - 1) * 6 + 1;
  const lastItem = Math.min(page * 6, total);
  const noInventoryAtAll = counts.ALL === 0 && !search.trim();

  return (
    <div className="space-y-5">
      <section className="flex min-h-[74px] flex-wrap items-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-4 shadow-sm">
        <div className="relative w-full max-w-[175px]">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Cari nama barang..."
            className="h-[35px] w-full rounded-lg border border-slate-300 bg-[#f7f6f5] pl-8 pr-3 text-xs outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="flex flex-wrap items-center rounded-lg border border-slate-300 bg-[#f7f6f5] p-1">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatus(tab.value);
                setPage(1);
              }}
              className={`flex h-[31px] items-center gap-2 rounded-md px-3 text-xs transition ${
                status === tab.value
                  ? "bg-white font-semibold text-blue-600 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
              <span className="text-[10px] text-slate-500">
                {counts[tab.value] ?? 0}
              </span>
            </button>
          ))}
        </div>

        {canManage && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Link
              href="/activities/new"
              className="inline-flex h-[46px] items-center gap-2 rounded-lg border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
            >
              <ClipboardList size={17} />
              Catat Perubahan Stok
            </Link>
            <button
              type="button"
              onClick={() => setModalItem(null)}
              className="inline-flex h-[46px] items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus size={18} />
              Tambah Barang
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-blue-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] border-collapse text-left text-sm">
            <thead className="bg-[#eaf2ff] text-xs font-semibold text-slate-600">
              <tr className="h-[58px]">
                <th className="w-[25%] border-r border-slate-200 px-6 text-center">Nama Barang</th>
                <th className="w-[10%] border-r border-slate-200 px-4">Sisa Stok</th>
                <th className="w-[11%] border-r border-slate-200 px-4">Batas Minimum</th>
                <th className="w-[9%] border-r border-slate-200 px-4">Satuan</th>
                <th className="w-[13%] border-r border-slate-200 px-4 text-center">Status</th>
                <th className="px-6 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="h-[300px] text-center text-sm text-slate-400">
                    Memuat data persediaan...
                  </td>
                </tr>
              ) : rows.length > 0 ? (
                rows.map((item) => (
                  <tr
                    key={item.id}
                    className="h-[93px] border-t border-blue-100 transition hover:bg-slate-50/70"
                  >
                    <td className="border-r border-slate-200 px-6 text-center font-semibold text-slate-800">
                      {item.name}
                    </td>
                    <td className="border-r border-slate-200 px-4 font-medium tabular-nums text-slate-800">
                      {formatInventoryQuantity(item.currentStock)}
                    </td>
                    <td className="border-r border-slate-200 px-4 tabular-nums text-slate-800">
                      {formatInventoryQuantity(item.minimumStock)}
                    </td>
                    <td className="border-r border-slate-200 px-4 text-slate-800">
                      {item.unit}
                    </td>
                    <td className="border-r border-slate-200 px-3 text-center">
                      <InventoryStatusBadge status={item.status} />
                    </td>
                    <td className="px-5">
                      <div className="flex items-center justify-center gap-3 whitespace-nowrap">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => setModalItem(item)}
                            className="rounded-md p-1.5 text-blue-600 transition hover:bg-blue-50"
                            title={`Edit ${item.name}`}
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil size={17} />
                          </button>
                        )}
                        <Link
                          href={`/inventory/${item.id}`}
                          className="inline-flex items-center gap-2 font-semibold text-blue-600 transition hover:text-blue-800"
                        >
                          Lihat Detail
                          <ArrowRight size={20} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="p-0">
                    <div className="flex min-h-[620px] flex-col items-center justify-center px-6 py-12 text-center">
                      {noInventoryAtAll ? (
                        <>
                          <div className="mb-8 flex h-24 w-24 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                            <Package size={60} strokeWidth={1.2} />
                          </div>
                          <h2 className="text-2xl font-bold text-slate-900">
                            Belum ada barang
                          </h2>
                          <p className="mt-2 max-w-[430px] text-sm leading-6 text-slate-600">
                            Tambahkan barang pertama untuk mulai memantau
                            persediaan pakan, probiotik, vitamin, dan bahan
                            operasional tambak secara akurat.
                          </p>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => setModalItem(null)}
                              className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
                            >
                              <Plus size={17} />
                              Tambah Barang Pertama
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                            <Search size={28} />
                          </div>
                          <h2 className="text-lg font-semibold text-slate-800">
                            Barang tidak ditemukan
                          </h2>
                          <p className="mt-1 text-sm text-slate-500">
                            Ubah kata pencarian atau filter status persediaan.
                          </p>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-100 px-6 py-4 text-xs text-slate-500">
          <p>
            Menampilkan <strong className="font-semibold text-slate-700">{firstItem}</strong> sampai{" "}
            <strong className="font-semibold text-slate-700">{lastItem}</strong> dari{" "}
            <strong className="font-semibold text-slate-700">{total}</strong> barang
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-3 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Sebelumnya
            </button>
            <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-blue-600 px-2 font-semibold text-white">
              {page}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-3 text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Selanjutnya <ChevronRight size={14} />
            </button>
          </div>
        </footer>
      </section>

      {modalItem !== undefined && canManage && (
        <InventoryFormModal
          key={modalItem?.id ?? "new"}
          item={modalItem}
          onClose={() => setModalItem(undefined)}
          onSaved={handleSaved}
        />
      )}

      {toast && (
        <div className="fixed right-5 top-[88px] z-[60] flex w-[min(390px,calc(100vw-40px))] gap-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-xl">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Check size={19} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-slate-900">{toast.title}</p>
              <span className="whitespace-nowrap text-[10px] text-slate-400">Baru saja</span>
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-600">{toast.description}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="h-fit rounded p-0.5 text-slate-400 hover:bg-slate-100"
            aria-label="Tutup notifikasi"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
