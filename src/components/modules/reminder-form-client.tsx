"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Trash2, Info, CalendarClock, Droplets, Package } from "lucide-react";

type PondOption = { id: string; name: string };
type UserOption = { id: string; name: string; role: string };
type DeviceOption = {
  id: string; name: string; deviceCode: string; type: "SENSOR" | "FEEDER"; pondId: string; pond: { name: string };
};
type InventoryOption = { id: string; name: string; unit: string; currentStock: string; minimumStock: string };
type Props = { ponds: PondOption[]; users: UserOption[]; devices: DeviceOption[]; inventoryItems: InventoryOption[] };
type Parameter = "PH" | "TEMPERATURE" | "TDS";
type ThresholdDraft = { parameter: Parameter; minimum: string; maximum: string };
type InventoryActionDraft = { id: string; direction: "IN" | "OUT"; itemId: string; quantity: string };

const inputClass = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "mb-1.5 block text-[12px] font-bold text-slate-800";
const cardClass = "rounded-xl border border-slate-300 bg-[#f7f6f5] p-4 sm:p-5";
const dayOptions = [
  { value: 1, label: "Senin" }, { value: 2, label: "Selasa" }, { value: 3, label: "Rabu" },
  { value: 4, label: "Kamis" }, { value: 5, label: "Jumat" }, { value: 6, label: "Sabtu" }, { value: 0, label: "Minggu" },
];
const parameterDefaults: ThresholdDraft[] = [
  { parameter: "PH", minimum: "6.5", maximum: "8.5" },
  { parameter: "TEMPERATURE", minimum: "6.5", maximum: "7.5" },
  { parameter: "TDS", minimum: "6.5", maximum: "8.3" },
];
const parameterLabels: Record<Parameter, string> = { PH: "pH Air", TEMPERATURE: "Suhu Air", TDS: "TDS" };
const parameterUnits: Record<Parameter, string> = { PH: "pH", TEMPERATURE: "°C", TDS: "mg/L" };
const newAction = (): InventoryActionDraft => ({ id: crypto.randomUUID(), direction: "OUT", itemId: "", quantity: "" });

export default function ReminderFormClient({ ponds, users, devices, inventoryItems }: Props) {
  const router = useRouter();
  const [triggerType, setTriggerType] = useState<"DEVICE_METRIC" | "MAINTENANCE_SCHEDULE">("DEVICE_METRIC");
  const [name, setName] = useState("");
  const [pondId, setPondId] = useState("");
  const [instruction, setInstruction] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [thresholds, setThresholds] = useState<ThresholdDraft[]>(parameterDefaults);
  const [selectedParameters, setSelectedParameters] = useState<Parameter[]>(["PH", "TEMPERATURE", "TDS"]);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [times, setTimes] = useState<string[]>(["07:00"]);
  const [actionMode, setActionMode] = useState<"MANUAL" | "AUTOMATIC">("MANUAL");
  const [feederDeviceId, setFeederDeviceId] = useState("");
  const [feedItemId, setFeedItemId] = useState("");
  const [throwCount, setThrowCount] = useState("1");
  const [plannedIterationCount, setPlannedIterationCount] = useState("1");
  const [inventoryActions, setInventoryActions] = useState<InventoryActionDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const pondFeeders = useMemo(() => devices.filter((device) => device.type === "FEEDER" && device.pondId === pondId), [devices, pondId]);
  const assignableUsers = useMemo(() => users.filter((user) => user.role === "PENGELOLA" || user.role === "ADMIN"), [users]);

  function updateThreshold(parameter: Parameter, key: "minimum" | "maximum", value: string) {
    setThresholds((current) => current.map((row) => row.parameter === parameter ? { ...row, [key]: value } : row));
  }

  function toggleParameter(parameter: Parameter) {
    setSelectedParameters((current) => current.includes(parameter) ? current.filter((item) => item !== parameter) : [...current, parameter]);
  }

  function toggleDay(day: number) {
    setDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day]);
  }

  function addTime() { setTimes((current) => [...current, "12:00"]); }
  function updateTime(index: number, value: string) { setTimes((current) => current.map((time, i) => i === index ? value : time)); }
  function removeTime(index: number) { setTimes((current) => current.filter((_, i) => i !== index)); }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!name.trim()) return setError("Nama jadwal/pengingat wajib diisi.");
    if (!pondId) return setError("Kolam sasaran wajib dipilih.");
    if (!instruction.trim()) return setError("Instruksi tindakan wajib diisi.");

    const iterationCount = Number(plannedIterationCount);
    if (!Number.isInteger(iterationCount) || iterationCount < 1) return setError("Jumlah iterasi minimal 1.");

    let payload: Record<string, unknown>;
    if (triggerType === "DEVICE_METRIC") {
      if (selectedParameters.length === 0) return setError("Pilih minimal satu indikator sensor.");
      if (!assignedToId) return setError("Pilih Pengguna yang bertanggung jawab.");
      const conditions = selectedParameters.map((parameter) => {
        const row = thresholds.find((item) => item.parameter === parameter)!;
        return { parameter, minimum: Number(row.minimum), maximum: Number(row.maximum) };
      });
      for (const row of conditions) {
        if (!Number.isFinite(row.minimum) || !Number.isFinite(row.maximum) || row.minimum >= row.maximum) {
          return setError(`Batas minimum dan maksimum ${parameterLabels[row.parameter]} tidak valid.`);
        }
      }
      payload = {
        name: name.trim(), triggerType: "DEVICE_METRIC", pondId, actionMode: "MANUAL", assignedToId,
        instruction: instruction.trim(), plannedIterationCount: iterationCount, logicBetweenGroups: "OR",
        conditionGroups: conditions.map((row, index) => ({
          label: parameterLabels[row.parameter], groupOrder: index + 1, logicOperator: "AND",
          conditions: [{ source: "WATER_QUALITY", parameter: row.parameter, metricKey: row.parameter, operator: "OUTSIDE_RANGE", value: row.minimum, upperValue: row.maximum, unit: parameterUnits[row.parameter] }],
        })),
        inventoryActions: inventoryActions.filter((item) => item.itemId || item.quantity).map((item) => ({ direction: item.direction, itemId: item.itemId, quantity: Number(item.quantity) })),
      };
    } else {
      if (days.length === 0) return setError("Pilih minimal satu hari pelaksanaan.");
      if (times.length === 0 || times.some((time) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return setError("Pilih minimal satu jam pelaksanaan yang valid.");
      if (new Set(times).size !== times.length) return setError("Jam pelaksanaan tidak boleh duplikat.");
      if (actionMode === "MANUAL" && !assignedToId) return setError("Pilih Pengguna yang bertanggung jawab.");
      if (actionMode === "AUTOMATIC") {
        if (!feederDeviceId || !feedItemId || !Number.isInteger(Number(throwCount)) || Number(throwCount) < 1) return setError("Pilih Auto-Feeder, pakan, dan jumlah lemparan yang valid.");
      }
      payload = {
        name: name.trim(), triggerType: "MAINTENANCE_SCHEDULE", pondId, actionMode,
        assignedToId: actionMode === "MANUAL" ? assignedToId : null,
        feederDeviceId: actionMode === "AUTOMATIC" ? feederDeviceId : null,
        feedItemId: actionMode === "AUTOMATIC" ? feedItemId : null,
        throwCount: actionMode === "AUTOMATIC" ? Number(throwCount) : null,
        maintenanceTask: name.trim(), instruction: instruction.trim(),
        plannedIterationCount: iterationCount, scheduleTimezone: "Asia/Jakarta",
        scheduleSlots: days.flatMap((dayOfWeek) => times.map((time) => ({ dayOfWeek, time }))),
        inventoryActions: inventoryActions.filter((item) => item.itemId || item.quantity).map((item) => ({ direction: item.direction, itemId: item.itemId, quantity: Number(item.quantity) })),
      };
    }

    for (const action of inventoryActions.filter((item) => item.itemId || item.quantity)) {
      if (!action.itemId || !Number.isFinite(Number(action.quantity)) || Number(action.quantity) <= 0) {
        return setError("Template mutasi barang harus memiliki barang dan jumlah lebih dari 0.");
      }
    }

    setSaving(true);
    try {
      const response = await fetch("/api/reminders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.message || "Gagal menyimpan jadwal dan pengingat.");
      router.push("/reminders");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal menyimpan jadwal dan pengingat.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="min-h-[calc(100vh-7rem)] pb-24">
      <div className="mx-auto w-full max-w-[1180px] space-y-6">
        <header>
          <h1 className="text-xl font-bold text-slate-900">Buat Jadwal & Pengingat</h1>
          <p className="mt-1 text-sm text-slate-500">Indikator kualitas air hanya berasal dari sensor pH, suhu, dan TDS. Auto-Feeder dipilih sebagai pelaksana pada jadwal.</p>
        </header>

        <section className="space-y-3">
          <label className={labelClass}>Nama Jadwal / Pengingat <span className="text-red-500">*</span></label>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Contoh: Pemberian pakan pagi" className={inputClass} maxLength={150} required />
          <label className={labelClass}>Kolam Sasaran <span className="text-red-500">*</span></label>
          <select className={inputClass} value={pondId} onChange={(event) => { setPondId(event.target.value); setFeederDeviceId(""); }} required>
            <option value="">Pilih kolam</option>
            {ponds.map((pond) => <option key={pond.id} value={pond.id}>{pond.name}</option>)}
          </select>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><CalendarClock size={17} /> Jenis Pengingat</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <button type="button" onClick={() => setTriggerType("DEVICE_METRIC")} className={`rounded-xl border p-4 text-left ${triggerType === "DEVICE_METRIC" ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white"}`}>
              <div className="flex items-center gap-2 font-semibold text-slate-900"><Droplets size={17} /> Kondisi Kualitas Air</div>
              <p className="mt-1 text-xs text-slate-500">Memicu pengingat ketika nilai sensor melewati batas yang ditentukan.</p>
            </button>
            <button type="button" onClick={() => setTriggerType("MAINTENANCE_SCHEDULE")} className={`rounded-xl border p-4 text-left ${triggerType === "MAINTENANCE_SCHEDULE" ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white"}`}>
              <div className="flex items-center gap-2 font-semibold text-slate-900"><CalendarClock size={17} /> Jadwal Pemeliharaan</div>
              <p className="mt-1 text-xs text-slate-500">Menjalankan pengingat atau jadwal Auto-Feeder pada hari dan jam tertentu.</p>
            </button>
          </div>
        </section>

        {triggerType === "DEVICE_METRIC" ? (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Indikator Sensor dan Ambang Batas</h2>
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900"><Info size={14} className="mr-1 inline" /> Batas pada halaman monitoring kolam membaca konfigurasi aktif dari bagian ini. Setiap kolam menggunakan satu konfigurasi sensor aktif; menyimpan konfigurasi baru akan menggantikan konfigurasi sensor aktif sebelumnya.</div>
            {parameterDefaults.map((item) => {
              const row = thresholds.find((value) => value.parameter === item.parameter)!;
              const selected = selectedParameters.includes(item.parameter);
              return (
                <div key={item.parameter} className={`grid gap-3 rounded-xl border p-4 md:grid-cols-[1.2fr_1fr_1fr] md:items-end ${selected ? "border-slate-300 bg-white" : "border-slate-200 bg-slate-50"}`}>
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-800"><input type="checkbox" checked={selected} onChange={() => toggleParameter(item.parameter)} /> {parameterLabels[item.parameter]}</label>
                  <label><span className={labelClass}>Batas Minimum ({parameterUnits[item.parameter]})</span><input type="number" step="any" disabled={!selected} value={row.minimum} onChange={(event) => updateThreshold(item.parameter, "minimum", event.target.value)} className={inputClass} /></label>
                  <label><span className={labelClass}>Batas Maksimum ({parameterUnits[item.parameter]})</span><input type="number" step="any" disabled={!selected} value={row.maximum} onChange={(event) => updateThreshold(item.parameter, "maximum", event.target.value)} className={inputClass} /></label>
                </div>
              );
            })}
            <label className={labelClass}>Pengguna yang Ditugaskan <span className="text-red-500">*</span></label>
            <select className={inputClass} value={assignedToId} onChange={(event) => setAssignedToId(event.target.value)} required>
              <option value="">Pilih Pengguna</option>
              {assignableUsers.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select>
          </section>
        ) : (
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Pengaturan Hari dan Jam</h2>
            <div className={cardClass}>
              <label className={labelClass}>Hari Pelaksanaan <span className="text-red-500">*</span></label>
              <div className="flex flex-wrap gap-2">
                {dayOptions.map((day) => <button type="button" key={day.value} onClick={() => toggleDay(day.value)} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${days.includes(day.value) ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}>{day.label}</button>)}
              </div>
              <div className="mt-4 space-y-2">
                <label className={labelClass}>Jam Pelaksanaan <span className="text-red-500">*</span></label>
                {times.map((time, index) => <div key={index} className="flex max-w-sm gap-2"><input type="time" value={time} onChange={(event) => updateTime(index, event.target.value)} className={inputClass} /><button type="button" disabled={times.length === 1} onClick={() => removeTime(index)} className="rounded-lg border border-slate-200 px-3 text-slate-500 disabled:opacity-30" aria-label="Hapus jam"><Trash2 size={15} /></button></div>)}
                <button type="button" onClick={addTime} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700"><Plus size={14} /> Tambah Jam</button>
              </div>
              <p className="mt-3 text-xs text-slate-500">Setiap kombinasi hari dan jam akan disimpan sebagai jadwal mingguan. Zona waktu: WIB (Asia/Jakarta).</p>
            </div>
            <div className={cardClass}>
              <label className={labelClass}>Pelaksana <span className="text-red-500">*</span></label>
              <div className="mb-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => { setActionMode("MANUAL"); setFeederDeviceId(""); }} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${actionMode === "MANUAL" ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}>Pengelola</button>
                <button type="button" onClick={() => { setActionMode("AUTOMATIC"); setAssignedToId(""); setInventoryActions([]); }} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${actionMode === "AUTOMATIC" ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}>Auto-Feeder</button>
              </div>
              {actionMode === "MANUAL" ? (
                <select className={inputClass} value={assignedToId} onChange={(event) => setAssignedToId(event.target.value)} required><option value="">Pilih Pengguna</option>{assignableUsers.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  <label><span className={labelClass}>Perangkat Feeder</span><select className={inputClass} value={feederDeviceId} onChange={(event) => setFeederDeviceId(event.target.value)} required><option value="">Pilih Auto-Feeder</option>{pondFeeders.map((device) => <option key={device.id} value={device.id}>{device.name} ({device.deviceCode})</option>)}</select></label>
                  <label><span className={labelClass}>Jenis Pakan</span><select className={inputClass} value={feedItemId} onChange={(event) => setFeedItemId(event.target.value)} required><option value="">Pilih pakan</option>{inventoryItems.map((item) => <option key={item.id} value={item.id}>{item.name} · stok {item.currentStock} {item.unit}</option>)}</select></label>
                  <label><span className={labelClass}>Jumlah Lemparan per Jadwal</span><input type="number" min="1" step="1" value={throwCount} onChange={(event) => setThrowCount(event.target.value)} className={inputClass} required /></label>
                </div>
              )}
              {actionMode === "AUTOMATIC" && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Jadwal Auto-Feeder tersimpan sebagai konfigurasi. Pengiriman perintah fisik belum diaktifkan sampai integrasi Firebase, autentikasi perangkat, dan callback hasil feeder selesai.</p>}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <label className={labelClass}>Catatan / Instruksi Prosedur Standar <span className="text-red-500">*</span></label>
          <textarea rows={3} value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="Tuliskan tindakan yang harus dilakukan ketika pengingat aktif..." className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-[13px] outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" required />
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Package size={17} /> Template Pengeluaran & Pemasukan Barang (Opsional)</h2>
          <p className="text-xs text-slate-500">Template hanya mengisi formulir IF-6 ketika Pengelola menindaklanjuti pengingat. Stok tidak berubah saat membuat jadwal. Untuk Auto-Feeder, mutasi stok harus dihitung dari hasil lemparan yang terkonfirmasi sehingga template manual tidak digunakan.</p>
          <div className={cardClass}>
            {inventoryActions.map((action) => <div key={action.id} className="mb-3 grid gap-2 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-[1fr_1.4fr_0.7fr_auto] md:items-end">
              <label><span className={labelClass}>Jenis</span><select className={inputClass} value={action.direction} onChange={(event) => setInventoryActions((current) => current.map((row) => row.id === action.id ? { ...row, direction: event.target.value as "IN" | "OUT" } : row))}><option value="OUT">Pengeluaran</option><option value="IN">Pemasukan</option></select></label>
              <label><span className={labelClass}>Barang</span><select className={inputClass} value={action.itemId} onChange={(event) => setInventoryActions((current) => current.map((row) => row.id === action.id ? { ...row, itemId: event.target.value } : row))}><option value="">Pilih barang</option>{inventoryItems.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}</select></label>
              <label><span className={labelClass}>Jumlah</span><input type="number" min="0.001" step="0.001" className={inputClass} value={action.quantity} onChange={(event) => setInventoryActions((current) => current.map((row) => row.id === action.id ? { ...row, quantity: event.target.value } : row))} /></label>
              <button type="button" onClick={() => setInventoryActions((current) => current.filter((row) => row.id !== action.id))} className="h-10 rounded-lg border border-slate-200 px-3 text-slate-500 hover:text-red-600" aria-label="Hapus template"><Trash2 size={15} /></button>
            </div>)}
            <button type="button" disabled={triggerType === "MAINTENANCE_SCHEDULE" && actionMode === "AUTOMATIC"} onClick={() => setInventoryActions((current) => [...current, newAction()])} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 disabled:opacity-40"><Plus size={14} /> Tambah Barang</button>
          </div>
        </section>

        <section className="max-w-sm space-y-1">
          <label className={labelClass}>Jumlah Iterasi Pelaksanaan</label>
          <input type="number" min="1" step="1" value={plannedIterationCount} onChange={(event) => setPlannedIterationCount(event.target.value)} className={inputClass} />
        </section>

        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}
      </div>
      <div className="sticky bottom-0 z-30 mt-8 border-t border-slate-300 bg-white/95 px-4 py-3 shadow-[0_-4px_14px_rgba(15,23,42,0.05)] backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3">
          <button type="button" onClick={() => router.push("/reminders")} disabled={saving} className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-slate-500 hover:bg-slate-100"><ArrowLeft size={15} /> Batal</button>
          <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"><Save size={15} /> {saving ? "Menyimpan..." : "Simpan Jadwal & Pengingat"}</button>
        </div>
      </div>
    </form>
  );
}
