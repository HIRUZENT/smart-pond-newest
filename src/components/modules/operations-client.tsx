"use client";
import { useEffect, useState } from "react";
import { RefreshCw, Wallet, ClipboardList, CheckCircle2, Clock3 } from "lucide-react";

export default function OperationsClient() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/operations", { cache: "no-store" });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.message || "Gagal mengambil laporan");
      setData(json.data);
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal memuat laporan"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  const cards = [
    { label: "Total Aktivitas", value: data?.counts.total ?? 0, icon: ClipboardList },
    { label: "Untuk Dilakukan", value: data?.counts.todo ?? 0, icon: Clock3 },
    { label: "Selesai", value: data?.counts.completed ?? 0, icon: CheckCircle2 },
    { label: "Total Pengeluaran", value: `Rp ${Number(data?.totalExpense ?? 0).toLocaleString("id-ID")}`, icon: Wallet },
  ];
  return <div className="space-y-5">
    <div className="flex items-center justify-between rounded-xl border bg-white p-5"><div><h1 className="text-xl font-bold">Aktivitas & Biaya Operasional</h1><p className="mt-1 text-sm text-slate-500">Rekap berdasarkan aktivitas, pengeluaran, mutasi persediaan, dan eksekusi feeder.</p></div><button onClick={() => void load()} className="rounded-lg border p-2"><RefreshCw size={16}/></button></div>
    {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(c => { const Icon = c.icon; return <div key={c.label} className="rounded-xl border bg-white p-4"><div className="flex items-center justify-between text-sm text-slate-500">{c.label}<Icon size={17}/></div><div className="mt-3 text-2xl font-bold">{loading ? "…" : c.value}</div></div>; })}</div>
    <div className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Riwayat Aktivitas</h2><div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-3 text-left">Waktu</th><th className="p-3 text-left">Aktivitas</th><th className="p-3 text-left">Kolam</th><th className="p-3 text-left">Status</th><th className="p-3 text-right">Pengeluaran</th></tr></thead><tbody>{(data?.activities ?? []).map((a: any) => <tr key={a.id} className="border-t"><td className="p-3">{new Date(a.activityAt).toLocaleString("id-ID")}</td><td className="p-3">{a.title}</td><td className="p-3">{a.pond.name}</td><td className="p-3">{a.status}</td><td className="p-3 text-right">Rp {a.expenses.reduce((s: number, e: any) => s + Number(e.amount), 0).toLocaleString("id-ID")}</td></tr>)}{!loading && (data?.activities?.length ?? 0) === 0 && <tr><td colSpan={5} className="p-8 text-center text-slate-400">Belum ada aktivitas pada periode ini.</td></tr>}</tbody></table></div></div>
  </div>;
}
