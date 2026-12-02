"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUp,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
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
import { formatInventoryQuantity } from "@/lib/inventory";

type DirectionFilter = "ALL" | "IN" | "OUT";
type DateRangeFilter = "THIS_MONTH" | "LAST_30_DAYS" | "ALL_TIME";

type MovementRow = {
  id: string;
  direction: "IN" | "OUT";
  source: "MANUAL" | "FEEDER";
  quantity: number;
  unitSnapshot: string;
  occurredAt: string;
  note: string | null;
  activityTitle: string | null;
  pondName: string | null;
  createdBy: { id: string; name: string; role: string } | null;
  deviceName: string | null;
};

type MovementResponse = {
  success?: boolean;
  message?: string;
  data?: MovementRow[];
  counts?: { ALL: number; IN: number; OUT: number };
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    totalHistory: number;
    hasAnyHistory: boolean;
  };
};

type Props = {
  initialItem: InventoryFormItem;
  canManage: boolean;
};

const DIRECTION_TABS: { value: DirectionFilter; label: string }[] = [
  { value: "ALL", label: "Semua" },
  { value: "IN", label: "Masuk (+)" },
  { value: "OUT", label: "Keluar (-)" },
];

function formatJakartaDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function formatJakartaTime(value: string) {
  return `${new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(new Date(value))} WIB`;
}

function roleLabel(role: string) {
  if (role === "PENGELOLA") return "Pengelola Tambak";
  if (role === "ADMIN") return "Admin";
  return role;
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function InventoryDetailClient({
  initialItem,
  canManage,
}: Props) {
  const [item, setItem] = useState(initialItem);
  const [direction, setDirection] = useState<DirectionFilter>("ALL");
  const [range, setRange] = useState<DateRangeFilter>("THIS_MONTH");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [counts, setCounts] = useState({ ALL: 0, IN: 0, OUT: 0 });
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalHistory, setTotalHistory] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState("");

  const loadMovements = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      direction,
      range,
      search,
      page: String(page),
      limit: "10",
    });
    try {
      const response = await fetch(
        `/api/inventory/${item.id}/movements?${params.toString()}`,
        { cache: "no-store", signal },
      );
      const json = (await response.json()) as MovementResponse;
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal memuat riwayat perubahan stok.");
      }
      setMovements(json.data ?? []);
      setCounts(json.counts ?? { ALL: 0, IN: 0, OUT: 0 });
      setTotal(json.meta?.total ?? 0);
      setTotalPages(json.meta?.totalPages ?? 1);
      setTotalHistory(json.meta?.totalHistory ?? 0);
      if (json.meta?.page && json.meta.page !== page) setPage(json.meta.page);
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") return;
      setError(
        caught instanceof Error
          ? caught.message
          : "Terjadi kesalahan saat memuat riwayat stok.",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [direction, item.id, page, range, search]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        return loadMovements(controller.signal);
      }
    });
    return () => controller.abort();
  }, [loadMovements]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const monthLabel = useMemo(
    () => new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date()),
    [],
  );

  async function handleItemSaved(name: string) {
    setEditing(false);
    try {
      const response = await fetch(`/api/inventory/${item.id}`, {
        cache: "no-store",
      });
      const json = await response.json();
      if (response.ok && json.success && json.data) {
        const data = json.data;
        setItem((previous) => ({
          ...previous,
          name: data.name,
          unit: data.unit,
          currentStock: Number(data.currentStock),
          minimumStock: Number(data.minimumStock),
          status:
            Number(data.currentStock) <= 0
              ? "HABIS"
              : Number(data.currentStock) <= Number(data.minimumStock)
                ? "STOK_RENDAH"
                : "AMAN",
        }));
      }
    } catch {
      // The save has succeeded; the next page refresh will reload the item.
    }
    setToast(`Informasi barang "${name}" berhasil diperbarui.`);
  }

  const exportParams = new URLSearchParams({
    direction,
    range,
    search,
  });
  const exportHref = `/api/inventory/${item.id}/movements/export?${exportParams.toString()}`;
  const firstItem = total === 0 ? 0 : (page - 1) * 10 + 1;
  const lastItem = Math.min(page * 10, total);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <Link href="/inventory" className="hover:text-blue-600">Persediaan</Link>
          <span>›</span>
          <span className="font-semibold text-slate-700">{item.name}</span>
        </div>
        <Link
          href="/inventory"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-800"
        >
          <ArrowLeft size={16} /> Kembali ke Daftar Persediaan
        </Link>
      </div>

      <section className="rounded-2xl border border-slate-100 bg-white px-5 py-5 md:px-7">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{item.name}</h1>
            <InventoryStatusBadge status={item.status} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#f1efee] px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-200"
              >
                <Pencil size={16} /> Edit Barang
              </button>
            )}
            <Link
              href={`/activities/new?itemId=${encodeURIComponent(item.id)}&direction=IN`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus size={16} /> Catat Barang Masuk
            </Link>
            <Link
              href={`/activities/new?itemId=${encodeURIComponent(item.id)}&direction=OUT`}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 text-sm font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              <ArrowUp size={16} /> Catat Barang Keluar
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl bg-[#f4f2f1] px-5 py-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              Satuan Pemakaian
              <Package size={17} className="text-slate-500" />
            </div>
            <p className="mt-3 text-xl font-bold text-slate-900">{item.unit}</p>
          </div>
          <div className={`rounded-xl px-5 py-4 ${item.status === "HABIS" ? "bg-red-50" : item.status === "STOK_RENDAH" ? "bg-amber-50" : "bg-emerald-50"}`}>
            <div className={`flex items-center justify-between text-xs font-semibold ${item.status === "HABIS" ? "text-red-700" : item.status === "STOK_RENDAH" ? "text-amber-800" : "text-emerald-800"}`}>
              Sisa Stok Saat Ini
              <AlertCircle size={17} />
            </div>
            <p className={`mt-2 text-3xl font-bold tabular-nums ${item.status === "HABIS" ? "text-red-700" : item.status === "STOK_RENDAH" ? "text-amber-800" : "text-emerald-800"}`}>
              {formatInventoryQuantity(item.currentStock)} <span className="text-sm font-semibold">{item.unit}</span>
            </p>
          </div>
          <div className="rounded-xl bg-[#f4f2f1] px-5 py-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              Batas Minimum Stok
              <Info size={17} className="text-slate-500" />
            </div>
            <p className="mt-3 text-xl font-bold text-slate-900">
              {formatInventoryQuantity(item.minimumStock)} <span className="text-sm font-semibold">{item.unit}</span>
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 px-1">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Riwayat Perubahan Stok</h2>
            <p className="text-xs text-slate-500">
              Catatan audit mutasi logistik barang masuk dan pemakaian harian kolam
            </p>
          </div>
          <a
            href={exportHref}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#f4f2f1] px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
          >
            <ArrowDownToLine size={15} /> Ekspor Log (CSV)
          </a>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center rounded-lg bg-[#f4f2f1] p-1">
            {DIRECTION_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setDirection(tab.value);
                  setPage(1);
                }}
                className={`h-8 rounded-md px-3 text-xs transition ${direction === tab.value ? "bg-white font-semibold text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
              >
                {tab.label} <span className="ml-1 text-[10px] text-slate-500">({counts[tab.value]})</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <CalendarDays size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <select
                value={range}
                onChange={(event) => {
                  setRange(event.target.value as DateRangeFilter);
                  setPage(1);
                }}
                className="h-9 min-w-[185px] appearance-none rounded-lg border-0 bg-[#f4f2f1] pl-9 pr-4 text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="THIS_MONTH">Bulan Ini ({monthLabel})</option>
                <option value="LAST_30_DAYS">30 Hari Terakhir</option>
                <option value="ALL_TIME">Semua Waktu</option>
              </select>
            </label>
            <label className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Cari aktivitas atau kolam..."
                className="h-9 w-[230px] rounded-lg border-0 bg-[#f4f2f1] pl-9 pr-3 text-xs outline-none focus:ring-2 focus:ring-blue-100"
              />
            </label>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle size={15} /> {error}
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-blue-100 bg-white shadow-sm">
          {loading ? (
            <div className="flex min-h-[300px] items-center justify-center text-sm text-slate-400">
              Memuat riwayat perubahan stok...
            </div>
          ) : movements.length > 0 ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-sm">
                  <thead className="bg-[#eaf2ff] text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <tr className="h-[46px]">
                      <th className="px-4 text-left">Waktu</th>
                      <th className="px-4 text-left">Arah Mutasi</th>
                      <th className="px-4 text-left">Kuantitas</th>
                      <th className="px-4 text-left">Aktivitas Operasional Terkait</th>
                      <th className="px-4 text-left">Petugas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((movement) => {
                      const isIn = movement.direction === "IN";
                      return (
                        <tr key={movement.id} className="min-h-[64px] border-t border-blue-100 hover:bg-slate-50/70">
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-slate-800">{formatJakartaDate(movement.occurredAt)}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">{formatJakartaTime(movement.occurredAt)}</p>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${isIn ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
                              {isIn ? <ArrowDown size={13} /> : <ArrowUp size={13} />}
                              {isIn ? "Masuk" : "Keluar"}
                            </span>
                          </td>
                          <td className={`px-4 py-3.5 font-bold tabular-nums ${isIn ? "text-emerald-600" : "text-rose-600"}`}>
                            {isIn ? "+" : "−"}{formatInventoryQuantity(movement.quantity)} {movement.unitSnapshot}
                          </td>
                          <td className="px-4 py-3.5">
                            {movement.activityTitle ? (
                              <Link href={`/activities/new?itemId=${encodeURIComponent(item.id)}&direction=IN`} className="font-medium text-blue-600 hover:text-blue-800">
                                {movement.activityTitle}
                              </Link>
                            ) : (
                              <span className="font-medium text-slate-700">Mutasi persediaan</span>
                            )}
                            {movement.pondName && (
                              <p className="mt-1 text-[11px] text-slate-500">{movement.pondName}</p>
                            )}
                            {movement.note && (
                              <p className="mt-1 max-w-[280px] truncate text-[11px] text-slate-500" title={movement.note}>{movement.note}</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {movement.source === "FEEDER" || movement.deviceName ? (
                              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-3 py-2 text-[11px] font-medium text-slate-700">
                                <Package size={13} className="text-blue-600" />
                                Otomatis • {movement.deviceName ?? "Feeder"}
                              </span>
                            ) : movement.createdBy ? (
                              <div className="flex min-w-[145px] items-center gap-2">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
                                  {initials(movement.createdBy.name)}
                                </span>
                                <span>
                                  <span className="block text-xs font-semibold text-slate-800">{movement.createdBy.name}</span>
                                  <span className="block text-[10px] text-slate-500">{roleLabel(movement.createdBy.role)}</span>
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">Sistem</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-100 px-5 py-3 text-xs text-slate-500">
                <span>Menampilkan {firstItem}–{lastItem} dari {total} mutasi barang</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    aria-label="Halaman sebelumnya"
                  ><ChevronLeft size={15} /></button>
                  <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-blue-600 px-2 font-semibold text-white">{page}</span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    aria-label="Halaman selanjutnya"
                  ><ChevronRight size={15} /></button>
                </div>
              </footer>
            </>
          ) : totalHistory === 0 ? (
            <div className="flex min-h-[520px] flex-col items-center justify-center px-6 py-12 text-center">
              <div className="relative mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-indigo-50">
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-slate-100 bg-[#f4f2f1] text-blue-600 shadow-sm">
                  <Archive size={42} strokeWidth={1.8} />
                </div>
                <span className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-white shadow-md">
                  <Package size={17} />
                </span>
              </div>
              <h3 className="text-xl font-bold text-slate-900">
                Belum ada riwayat perubahan stok untuk barang ini
              </h3>
              <p className="mt-2 max-w-[560px] text-sm leading-6 text-slate-600">
                Barang ini baru ditambahkan ke katalog atau belum pernah
                mengalami pencatatan mutasi barang masuk maupun pemakaian di
                kolam budidaya.
              </p>
              <Link
                href={`/activities/new?itemId=${encodeURIComponent(item.id)}&direction=IN`}
                className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                <Plus size={16} /> Catat Barang Masuk Sekarang
              </Link>
            </div>
          ) : (
            <div className="flex min-h-[300px] flex-col items-center justify-center px-6 text-center">
              <Search size={30} className="text-slate-300" />
              <h3 className="mt-3 font-semibold text-slate-800">Tidak ada mutasi yang sesuai</h3>
              <p className="mt-1 text-sm text-slate-500">Coba ubah jenis mutasi, periode, atau kata pencarian.</p>
            </div>
          )}
        </div>
      </section>

      {editing && canManage && (
        <InventoryFormModal
          key={item.id}
          item={item}
          onClose={() => setEditing(false)}
          onSaved={handleItemSaved}
        />
      )}

      {toast && (
        <div className="fixed right-5 top-[88px] z-[60] flex w-[min(390px,calc(100vw-40px))] items-start gap-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-xl">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check size={17} /></span>
          <p className="flex-1 text-xs leading-5 text-slate-700">{toast}</p>
          <button type="button" onClick={() => setToast("")} className="text-slate-400 hover:text-slate-700" aria-label="Tutup"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}

