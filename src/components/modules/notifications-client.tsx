"use client";
import { useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";
export default function NotificationsClient() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  async function load() {
    const r = await fetch("/api/notifications", { cache: "no-store" });
    const j = await r.json();
    if (!r.ok || !j.success) throw new Error(j.message || "Gagal memuat notifikasi");
    setRows(j.data);
  }
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  async function markRead(id: string) {
    const r = await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    const j = await r.json();
    if (!r.ok) { setError(j.message || "Gagal memperbarui notifikasi"); return; }
    await load();
  }
  return <div className="space-y-4"><div><h1 className="text-xl font-bold">Notifikasi</h1><p className="mt-1 text-sm text-slate-500">Notifikasi yang ditujukan kepada akun yang sedang login.</p></div>{error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="space-y-2">{rows.map(r => <div key={r.id} className="flex items-start gap-3 rounded-xl border bg-white p-4"><Bell className="mt-1 text-blue-600" size={18}/><div className="min-w-0 flex-1"><div className="flex justify-between gap-3"><b className="text-sm">{r.event.rule.name}</b><span className="text-xs text-slate-400">{new Date(r.createdAt).toLocaleString("id-ID")}</span></div><p className="mt-1 text-sm text-slate-600">{r.event.reason}</p><p className="mt-1 text-xs text-slate-400">{r.event.pond?.name ?? "Semua kolam"}</p></div>{!r.readAt && <button onClick={() => markRead(r.id)} className="rounded-lg border p-2 text-blue-600" title="Tandai dibaca"><Check size={16}/></button>}</div>)}{rows.length === 0 && <div className="rounded-xl border border-dashed bg-white p-10 text-center text-sm text-slate-400">Belum ada notifikasi.</div>}</div>
  </div>;
}
