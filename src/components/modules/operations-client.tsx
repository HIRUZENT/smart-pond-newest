"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Wallet, ClipboardList, CheckCircle2, Clock3, Plus, Search, Eye } from "lucide-react";

type PondOption = { id: string; name: string };
type OperationExpense = { amount: string | number };
type OperationActivity = {
  id: string;
  activityAt: string;
  title: string;
  activityType: string;
  pond: { id: string; name: string };
  status: string;
  expenses: OperationExpense[];
};
type OperationsData = {
  counts: { total: number; todo: number; inProgress: number; completed: number };
  totalExpense: string | number;
  activities: OperationActivity[];
};
type OperationsResponse = { success: boolean; message?: string; data: OperationsData };

function dateInputValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}
function toWibStart(date: string) { return new Date(`${date}T00:00:00+07:00`).toISOString(); }
function toWibEnd(date: string) { return new Date(`${date}T23:59:59.999+07:00`).toISOString(); }
function formatCurrency(value: number | string) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0);
}
function statusLabel(value: string) {
  return value === "TODO" ? "Untuk Dilakukan" : value === "IN_PROGRESS" ? "Sedang Dilakukan" : value === "COMPLETED" ? "Selesai" : value;
}
function typeLabel(value: string) {
  const labels: Record<string, string> = {
    FEEDING: "Pemberian Pakan", WATER_CHANGE: "Pergantian Air", WATER_ADDITION: "Penambahan Air",
    AERATOR_USE: "Penggunaan Aerator", POND_CLEANING: "Pembersihan Kolam", WATER_QUALITY_CHECK: "Pemeriksaan Kualitas Air",
    PROBIOTIC_TREATMENT: "Pemberian Probiotik", FOLLOW_UP: "Tindak Lanjut", INVENTORY_ADJUSTMENT: "Penyesuaian Persediaan", OTHER: "Lainnya",
  };
  return labels[value] ?? value;
}

export default function OperationsClient() {
  const router = useRouter();
  const today = dateInputValue(new Date());
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [pondId, setPondId] = useState("");
  const [status, setStatus] = useState("");
  const [activityType, setActivityType] = useState("");
  const [search, setSearch] = useState("");
  const [ponds, setPonds] = useState<PondOption[]>([]);
  const [data, setData] = useState<OperationsData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (from) params.set("from", toWibStart(from));
    if (to) params.set("to", toWibEnd(to));
    if (pondId) params.set("pondId", pondId);
    if (status) params.set("status", status);
    if (activityType) params.set("activityType", activityType);
    if (search.trim()) params.set("search", search.trim());
    return params.toString();
  }, [from, to, pondId, status, activityType, search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/operations?${query}`, { cache: "no-store" });
      const json = await response.json() as OperationsResponse;
      if (!response.ok || !json.success) throw new Error(json.message || "Gagal mengambil laporan operasional.");
      setData(json.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat laporan operasional.");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    let active = true;
    fetch("/api/ponds", { cache: "no-store" }).then((response) => response.json()).then((json) => {
      if (active && json.success && Array.isArray(json.data)) setPonds(json.data.map((pond: PondOption) => ({ id: pond.id, name: pond.name })));
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => { void load(); }, [load]);

  const cards = [
    { label: "Total Aktivitas", value: data?.counts.total ?? 0, icon: ClipboardList },
    { label: "Untuk Dilakukan", value: data?.counts.todo ?? 0, icon: Clock3 },
    { label: "Sedang Dilakukan", value: data?.counts.inProgress ?? 0, icon: Clock3 },
    { label: "Selesai", value: data?.counts.completed ?? 0, icon: CheckCircle2 },
    { label: "Total Pengeluaran", value: formatCurrency(data?.totalExpense ?? 0), icon: Wallet },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dce3ed] bg-white p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Ringkasan Operasional Tambak</h1>
          <p className="mt-1 text-sm text-slate-500">Ringkasan aktivitas, biaya, mutasi persediaan, dan eksekusi feeder.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><RefreshCw size={15} /> Muat Ulang</button>
          <button onClick={() => router.push("/activities/new?returnTo=%2Foperations")} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={15} /> Buat Operasional Baru</button>
        </div>
      </header>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => { const Icon = card.icon; return <div key={card.label} className="rounded-xl border border-[#dce3ed] bg-white p-4"><div className="flex items-center justify-between text-sm text-slate-500">{card.label}<Icon size={17} /></div><div className="mt-3 text-2xl font-bold text-slate-900">{loading ? "…" : card.value}</div></div>; })}
      </div>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-900">Filter Riwayat Operasional</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <label className="text-xs font-semibold text-slate-600">Dari Tanggal<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" /></label>
          <label className="text-xs font-semibold text-slate-600">Sampai Tanggal<input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal" /></label>
          <label className="text-xs font-semibold text-slate-600">Kolam<select value={pondId} onChange={(event) => setPondId(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"><option value="">Semua Kolam</option>{ponds.map((pond) => <option key={pond.id} value={pond.id}>{pond.name}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-600">Status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"><option value="">Semua Status</option><option value="TODO">Untuk Dilakukan</option><option value="IN_PROGRESS">Sedang Dilakukan</option><option value="COMPLETED">Selesai</option></select></label>
          <label className="text-xs font-semibold text-slate-600">Jenis Aktivitas<select value={activityType} onChange={(event) => setActivityType(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"><option value="">Semua Jenis</option><option value="FEEDING">Pemberian Pakan</option><option value="WATER_CHANGE">Pergantian Air</option><option value="WATER_ADDITION">Penambahan Air</option><option value="AERATOR_USE">Penggunaan Aerator</option><option value="POND_CLEANING">Pembersihan Kolam</option><option value="WATER_QUALITY_CHECK">Pemeriksaan Kualitas Air</option><option value="PROBIOTIC_TREATMENT">Pemberian Probiotik</option><option value="FOLLOW_UP">Tindak Lanjut</option><option value="INVENTORY_ADJUSTMENT">Penyesuaian Persediaan</option><option value="OTHER">Lainnya</option></select></label>
          <label className="text-xs font-semibold text-slate-600">Pencarian<div className="relative mt-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari aktivitas..." className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm font-normal" /></div></label>
        </div>
        <div className="flex justify-end"><button onClick={() => void load()} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700">Terapkan Filter</button></div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#dce3ed] bg-white">
        <div className="border-b border-[#e8edf4] p-5"><h2 className="font-semibold text-slate-900">Riwayat Aktivitas Operasional</h2><p className="mt-1 text-xs text-slate-500">{data?.activities.length ?? 0} aktivitas ditemukan. Pilih Lihat Detail untuk membuka formulir aktivitas yang sama dalam mode edit.</p></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500"><tr><th className="p-3 text-left">Waktu</th><th className="p-3 text-left">Aktivitas</th><th className="p-3 text-left">Jenis</th><th className="p-3 text-left">Kolam</th><th className="p-3 text-left">Status</th><th className="p-3 text-right">Pengeluaran</th><th className="p-3 text-right">Aksi</th></tr></thead>
            <tbody>
              {(data?.activities ?? []).map((activity) => (
                <tr key={activity.id} className="border-t border-[#e8edf4] text-slate-600 hover:bg-slate-50/70">
                  <td className="whitespace-nowrap p-3">{new Date(activity.activityAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</td>
                  <td className="p-3 font-medium text-slate-800">{activity.title}</td>
                  <td className="p-3">{typeLabel(activity.activityType)}</td>
                  <td className="p-3">{activity.pond.name}</td>
                  <td className="p-3"><span className={`rounded-full px-2.5 py-1 text-xs ${activity.status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" : activity.status === "IN_PROGRESS" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>{statusLabel(activity.status)}</span></td>
                  <td className="whitespace-nowrap p-3 text-right">{formatCurrency(activity.expenses.reduce((sum, expense) => sum + Number(expense.amount), 0))}</td>
                  <td className="p-3 text-right"><Link href={`/activities/new?activityId=${encodeURIComponent(activity.id)}&returnTo=%2Foperations`} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"><Eye size={13} /> Lihat Detail</Link></td>
                </tr>
              ))}
              {!loading && (data?.activities.length ?? 0) === 0 && <tr><td colSpan={7} className="p-8 text-center text-sm text-slate-400">Tidak ada aktivitas pada filter yang dipilih.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
