import Link from "next/link";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { Droplets, Bell, ClipboardList, Boxes, Users, Waves, Wallet, ArrowUpRight } from "lucide-react";

export default async function DashboardPage() {
  const context = await getAuthContext();
  if (!context) return null;
  const isAdmin = context.user.role === "ADMIN";

  const [pondCount, activeDevices, activityCount, inventoryCount, unreadCount] = await Promise.all([
    prisma.pond.count({ where: { isActive: true } }),
    prisma.device.count({ where: { isActive: true } }),
    prisma.operationalActivity.count({ where: { status: { in: ["TODO", "IN_PROGRESS"] } } }),
    prisma.inventoryItem.count({ where: { isActive: true } }),
    prisma.reminderRecipient.count({ where: { userId: context.user.id, readAt: null } }),
  ]);

  const modules = [
    { title: "Monitoring Kualitas Air", description: "Pantau pH, suhu, dan TDS kolam.", href: "/monitoring", icon: Droplets },
    { title: "Jadwal & Pengingat", description: "Atur aturan dan tinjau notifikasi.", href: "/reminders", icon: Bell },
    { title: "Catat Aktivitas Operasional", description: "Catat kegiatan dan tindak lanjut.", href: "/activities", icon: ClipboardList },
    { title: "Aktivitas & Biaya", description: "Telusuri riwayat dan pengeluaran.", href: "/operations", icon: Wallet },
    { title: "Kelola Stok", description: "Pantau stok dan mutasi barang.", href: "/inventory", icon: Boxes },
  ];

  return <div className="space-y-6">
    <section className="rounded-xl border bg-white p-6">
      <div className="text-xs font-semibold uppercase tracking-wider text-blue-600">SMART-POND / Dashboard</div>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Selamat datang, {context.user.name}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Platform monitoring kualitas air dan pengelolaan operasional tambak Pokdakan Pondok Lestari.</p>
      <span className="mt-4 inline-flex rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">{isAdmin ? "Administrator" : "Pengelola Tambak"}</span>
    </section>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[["Kolam Aktif", pondCount], ["Perangkat Aktif", activeDevices], ["Aktivitas Perlu Tindak Lanjut", activityCount], ["Jenis Persediaan", inventoryCount]].map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-4"><div className="text-xs text-slate-500">{label}</div><div className="mt-2 text-2xl font-bold">{value}</div></div>)}
    </section>
    <section><div className="mb-3 flex items-center justify-between"><div><h2 className="font-bold">Menu SMART-POND</h2><p className="text-xs text-slate-500">Pilih modul yang ingin dibuka.</p></div><Link href="/notifications" className="text-xs font-semibold text-blue-600">Notifikasi ({unreadCount})</Link></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{modules.map(m => { const Icon = m.icon; return <Link href={m.href} key={m.href} className="rounded-xl border bg-white p-5 transition hover:border-blue-200 hover:shadow-sm"><div className="inline-flex rounded-lg bg-blue-50 p-2.5 text-blue-600"><Icon size={20}/></div><h3 className="mt-3 text-sm font-bold">{m.title}</h3><p className="mt-1 text-xs text-slate-500">{m.description}</p><div className="mt-4 text-xs font-semibold text-blue-600">Buka modul <ArrowUpRight className="inline" size={13}/></div></Link>; })}</div>
    </section>
    {isAdmin && <section className="rounded-xl border bg-white p-5"><div className="flex items-center justify-between"><div><h2 className="font-bold">Administrasi</h2><p className="mt-1 text-xs text-slate-500">Pengelolaan akun, kolam, dan perangkat.</p></div><div className="flex gap-2"><Link href="/users" className="rounded-lg border px-3 py-2 text-xs font-semibold">Pengguna</Link><Link href="/ponds" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">Kelola Kolam</Link></div></div></section>}
  </div>;
}
