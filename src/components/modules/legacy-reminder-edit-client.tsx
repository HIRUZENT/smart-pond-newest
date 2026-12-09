"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import { notifyApp } from "@/lib/app-toast";

type DeviceOption = { id: string; name: string; deviceCode: string; type: string; pondId: string | null; isOnline: boolean };
type InventoryOption = { id: string; name: string; unit: string; currentStock: string; minimumStock: string };
type UserOption = {
  id: string;
  name: string;
  email: string;
};
type InitialRule = {
  id: string;
  name: string;
  triggerType: "WATER_QUALITY" | "MAINTENANCE_SCHEDULE" | "INVENTORY_LOW";
  pondId: string | null;
  pondName: string;
  parameter: string | null;
  instruction: string;
  actionMode: "MANUAL" | "AUTOMATIC" | "BOTH";
  assignedToId: string;
  feederDeviceId: string;
  minimumValue: string;
  maximumValue: string;
  scheduledAt: string;
  repeatIntervalMinutes: string;
  maintenanceTask: string;
  triggerItemId: string;
};
type Props = {
  initialRule: InitialRule;
  users: UserOption[];
  devices: DeviceOption[];
  inventoryItems: InventoryOption[];
};

function toLocalDateTime(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}
export default function LegacyReminderEditClient({ initialRule, users, devices, inventoryItems }: Props) {
  const router = useRouter();
  const [name, setName] = useState(initialRule.name);
  const [instruction, setInstruction] = useState(initialRule.instruction);
  const [actionMode, setActionMode] = useState<"MANUAL" | "AUTOMATIC">(initialRule.actionMode === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL");
  const [assignedToId, setAssignedToId] = useState(initialRule.assignedToId);
  const [feederDeviceId, setFeederDeviceId] = useState(initialRule.feederDeviceId);
  const [minimumValue, setMinimumValue] = useState(initialRule.minimumValue);
  const [maximumValue, setMaximumValue] = useState(initialRule.maximumValue);
  const [scheduledAt, setScheduledAt] = useState(toLocalDateTime(initialRule.scheduledAt));
  const [repeatIntervalMinutes, setRepeatIntervalMinutes] = useState(initialRule.repeatIntervalMinutes);
  const [maintenanceTask, setMaintenanceTask] = useState(initialRule.maintenanceTask);
  const [triggerItemId, setTriggerItemId] = useState(initialRule.triggerItemId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const availableFeeders = devices.filter((device) => device.type === "FEEDER" && device.isOnline && device.pondId === initialRule.pondId);
  const gramItems = inventoryItems.filter((item) => ["g", "gr", "gram", "grams"].includes(item.unit.trim().toLowerCase()));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        instruction: instruction.trim(),
        actionMode,
        assignedToId: actionMode === "MANUAL" ? assignedToId : null,
      };
      if (actionMode === "AUTOMATIC") {
        payload.feederDeviceId = feederDeviceId;
      }
      if (initialRule.triggerType === "WATER_QUALITY") {
        payload.minimumValue = minimumValue.trim() ? Number(minimumValue) : null;
        payload.maximumValue = maximumValue.trim() ? Number(maximumValue) : null;
      }
      if (initialRule.triggerType === "MAINTENANCE_SCHEDULE") {
        payload.maintenanceTask = maintenanceTask.trim();
        payload.scheduledAt = scheduledAt ? new Date(scheduledAt).toISOString() : null;
        payload.repeatIntervalMinutes = repeatIntervalMinutes.trim() ? Number(repeatIntervalMinutes) : null;
      }
      if (initialRule.triggerType === "INVENTORY_LOW") {
        payload.triggerItemId = triggerItemId;
      }

      const response = await fetch(`/api/reminders/${initialRule.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await response.json() as { success?: boolean; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message || "Gagal menyimpan perubahan pengingat.");
      setSuccess("Perubahan pengingat berhasil disimpan.");
      notifyApp({ type: "success", title: "Pengingat berhasil diperbarui", message: "Konfigurasi pengingat telah disimpan." });
      router.push("/reminders");
      router.refresh();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Terjadi kesalahan saat menyimpan pengingat.";
      setError(message);
      notifyApp({ type: "error", title: "Pengingat gagal diperbarui", message });
    } finally {
      setSaving(false);
    }
  }

  const labelClass = "mb-1.5 block text-xs font-semibold text-slate-700";
  const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";


  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-10">
      <button
        type="button"
        onClick={() => router.push("/reminders")}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700"
      >
        <ArrowLeft size={16} /> Kembali ke Pengingat
      </button>

      <div>
        <h1 className="text-xl font-bold text-slate-900">Edit Pengingat</h1>
        <p className="mt-1 text-sm text-slate-500">
          {initialRule.triggerType === "WATER_QUALITY"
            ? `Pemicu kualitas air · ${initialRule.parameter ?? "Parameter"}`
            : initialRule.triggerType === "MAINTENANCE_SCHEDULE"
              ? "Jadwal pemeliharaan"
              : "Pemicu stok minimum"}
        </p>
        {initialRule.pondName && (
          <p className="mt-1 text-xs text-slate-500">
            Kolam: {initialRule.pondName}
          </p>
        )}
      </div>

      <form
        onSubmit={(event) => void submit(event)}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <label className="block">
          <span className={labelClass}>Nama Pengingat *</span>
          <input
            className={inputClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={150}
            required
          />
        </label>

        {initialRule.triggerType === "WATER_QUALITY" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={labelClass}>Batas Minimum</span>
              <input
                type="number"
                step="0.01"
                className={inputClass}
                value={minimumValue}
                onChange={(event) => setMinimumValue(event.target.value)}
              />
            </label>
            <label>
              <span className={labelClass}>Batas Maksimum</span>
              <input
                type="number"
                step="0.01"
                className={inputClass}
                value={maximumValue}
                onChange={(event) => setMaximumValue(event.target.value)}
              />
            </label>
          </div>
        )}

        {initialRule.triggerType === "MAINTENANCE_SCHEDULE" && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <label className="block">
              <span className={labelClass}>Kegiatan Pemeliharaan *</span>
              <input
                className={inputClass}
                value={maintenanceTask}
                onChange={(event) => setMaintenanceTask(event.target.value)}
                required
              />
            </label>

            <label className="block">
              <span className={labelClass}>Tanggal dan Waktu Berikutnya *</span>
              <input
                type="datetime-local"
                className={inputClass}
                value={scheduledAt}
                onChange={(event) => setScheduledAt(event.target.value)}
                required
              />
            </label>

            <label className="block">
              <span className={labelClass}>Interval Pengulangan (menit)</span>
              <input
                type="number"
                min="1"
                step="1"
                className={inputClass}
                value={repeatIntervalMinutes}
                onChange={(event) => setRepeatIntervalMinutes(event.target.value)}
                placeholder="Kosongkan jika hanya sekali"
              />
            </label>

            <p className="text-[11px] text-slate-500">
              Contoh: 10.080 menit = 7 hari. Kosongkan untuk jadwal satu kali.
            </p>
          </div>
        )}

        {initialRule.triggerType === "INVENTORY_LOW" && (
          <label className="block">
            <span className={labelClass}>Barang Pemicu *</span>
            <select
              className={inputClass}
              value={triggerItemId}
              onChange={(event) => setTriggerItemId(event.target.value)}
              required
            >
              <option value="">Pilih barang</option>
              {inventoryItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · minimum {item.minimumStock} {item.unit}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              Peringatan stok minimum dikirim ke seluruh akun Pengelola.
            </p>
          </label>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>
              Pelaksana Tugas / Dikerjakan Oleh *
            </span>
            <select
              className={inputClass}
              value={actionMode}
              onChange={(event) =>
                setActionMode(event.target.value as "MANUAL" | "AUTOMATIC")
              }
              disabled={initialRule.triggerType === "INVENTORY_LOW"}
            >
              <option value="MANUAL">Pengelola Tambak</option>
              <option value="AUTOMATIC">Auto-Feeder (Otomatis)</option>
            </select>
          </label>
        </div>

        {actionMode === "MANUAL" && (
          <label className="block">
            <span className={labelClass}>
              Pengelola Penanggung Jawab *
            </span>
            <select
              className={inputClass}
              value={assignedToId}
              onChange={(event) => setAssignedToId(event.target.value)}
              required
            >
              <option value="">Pilih Pengelola</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} ({user.email})
                </option>
              ))}
            </select>
          </label>
        )}

        {actionMode === "AUTOMATIC" && (
          <div className="grid gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Auto-Feeder *</span>
              <select
                className={inputClass}
                value={feederDeviceId}
                onChange={(event) => setFeederDeviceId(event.target.value)}
                required
              >
                <option value="">Pilih perangkat online</option>
                {availableFeeders.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.name} ({device.deviceCode})
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <label className="block">
          <span className={labelClass}>Instruksi / Catatan *</span>
          <textarea
            className={`${inputClass} min-h-24`}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            required={initialRule.triggerType !== "INVENTORY_LOW"}
          />
        </label>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {success && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            {success}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            <Save size={16} />
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </div>
      </form>
    </div>
  );
}
