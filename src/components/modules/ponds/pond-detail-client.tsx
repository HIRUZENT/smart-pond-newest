"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Cpu,
  RefreshCw,
  Save,
  Wifi,
  WifiOff,
  Unlink,
  Power,
} from "lucide-react";

type DeviceType = "SENSOR" | "FEEDER";

type PondDevice = {
  id: string;
  pondId: string | null;
  name: string;
  deviceCode: string;
  type: DeviceType;
  isActive: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
  feederDoseGramsPerThrow: string | null;
};

type Thresholds = {
  phMinimum: number;
  phMaximum: number;
  temperatureMinimum: number;
  temperatureMaximum: number;
  tdsMinimum: number;
  tdsMaximum: number;
};

type ThresholdForm = Record<keyof Thresholds, string>;

function toThresholdForm(value: Thresholds): ThresholdForm {
  return {
    phMinimum: String(value.phMinimum),
    phMaximum: String(value.phMaximum),
    temperatureMinimum: String(value.temperatureMinimum),
    temperatureMaximum: String(value.temperatureMaximum),
    tdsMinimum: String(value.tdsMinimum),
    tdsMaximum: String(value.tdsMaximum),
  };
}

export type PondDetailInitialData = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  waterQualityThresholds: Thresholds;
  devices: PondDevice[];
};

function formatDate(value: string | null) {
  if (!value) return "Belum pernah mengirim heartbeat";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

function typeLabel(type: DeviceType) {
  return type === "SENSOR" ? "Sensor kualitas air" : "Auto-Feeder";
}

export default function PondDetailClient({
  initialPond,
}: {
  initialPond: PondDetailInitialData;
}) {
  const router = useRouter();
  const [pondName, setPondName] = useState(initialPond.name);
  const [pondDescription, setPondDescription] = useState(initialPond.description ?? "");
  const [pondActive, setPondActive] = useState(initialPond.isActive);
  const [waterThresholds, setWaterThresholds] = useState<ThresholdForm>(() =>
    toThresholdForm(initialPond.waterQualityThresholds)
  );
  const [devices, setDevices] = useState<PondDevice[]>(initialPond.devices);
  const [availableDevices, setAvailableDevices] = useState<PondDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [savingPond, setSavingPond] = useState(false);
  const [savingThresholds, setSavingThresholds] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [updatingDeviceId, setUpdatingDeviceId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refreshDeviceLists = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const [assignedResponse, availableResponse] = await Promise.all([
        fetch(`/api/devices?pondId=${encodeURIComponent(initialPond.id)}`, { cache: "no-store" }),
        fetch("/api/devices?unassigned=true", { cache: "no-store" }),
      ]);
      const [assignedJson, availableJson] = await Promise.all([
        assignedResponse.json(),
        availableResponse.json(),
      ]);
      if (!assignedResponse.ok || !assignedJson.success) {
        throw new Error(assignedJson.message || "Gagal memuat perangkat kolam.");
      }
      if (!availableResponse.ok || !availableJson.success) {
        throw new Error(availableJson.message || "Gagal memuat perangkat yang tersedia.");
      }
      setDevices(assignedJson.data as PondDevice[]);
      setAvailableDevices(availableJson.data as PondDevice[]);
      setSelectedDeviceId((current) =>
        availableJson.data.some((item: PondDevice) => item.id === current) ? current : ""
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memperbarui daftar perangkat.");
    } finally {
      setLoadingDevices(false);
    }
  }, [initialPond.id]);

  useEffect(() => {
    void refreshDeviceLists();
    // Status online diperbarui setiap 10 detik dengan membaca presence dari Firebase RTDB.
    const timer = window.setInterval(() => void refreshDeviceLists(), 10_000);
    return () => window.clearInterval(timer);
  }, [refreshDeviceLists]);

  async function savePond() {
    setSavingPond(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/ponds/${initialPond.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: pondName.trim(),
          description: pondDescription.trim(),
          isActive: pondActive,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menyimpan identitas kolam.");
      }
      setMessage("Identitas kolam berhasil disimpan.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSavingPond(false);
    }
  }

  async function saveWaterThresholds() {
    setSavingThresholds(true);
    setError("");
    setMessage("");

    if (Object.values(waterThresholds).some((value) => value.trim() === "")) {
      setError("Semua nilai ambang batas wajib diisi.");
      setSavingThresholds(false);
      return;
    }

    const parsed = Object.fromEntries(
      Object.entries(waterThresholds).map(([key, value]) => [key, Number(value)])
    ) as Thresholds;

    const values = Object.values(parsed);
    if (values.some((value) => !Number.isFinite(value))) {
      setError("Semua nilai ambang batas wajib diisi dengan angka yang valid.");
      setSavingThresholds(false);
      return;
    }

    if (parsed.phMinimum < 0 || parsed.phMaximum > 14 || parsed.phMinimum >= parsed.phMaximum) {
      setError("Rentang pH harus berada pada 0–14 dan batas minimum harus lebih kecil dari maksimum.");
      setSavingThresholds(false);
      return;
    }

    if (parsed.temperatureMinimum < 0 || parsed.temperatureMaximum > 100 || parsed.temperatureMinimum >= parsed.temperatureMaximum) {
      setError("Rentang suhu harus berada pada 0–100 °C dan batas minimum harus lebih kecil dari maksimum.");
      setSavingThresholds(false);
      return;
    }

    if (parsed.tdsMinimum < 0 || parsed.tdsMaximum > 999.99 || parsed.tdsMinimum >= parsed.tdsMaximum) {
      setError("Rentang TDS harus berada pada 0–999,99 mg/L dan batas minimum harus lebih kecil dari maksimum.");
      setSavingThresholds(false);
      return;
    }

    try {
      const response = await fetch(`/api/ponds/${initialPond.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waterQualityThresholds: parsed }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menyimpan ambang batas kualitas air.");
      }

      setMessage("Ambang batas kualitas air berhasil disimpan dan akan digunakan pada monitoring kolam ini.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan ambang batas.");
    } finally {
      setSavingThresholds(false);
    }
  }

  async function attachDevice() {
    if (!selectedDeviceId) {
      setError("Pilih perangkat yang sudah terdaftar terlebih dahulu.");
      return;
    }
    setAttaching(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/ponds/${initialPond.id}/devices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: selectedDeviceId }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menghubungkan perangkat.");
      }
      setMessage("Perangkat berhasil dihubungkan ke kolam.");
      setSelectedDeviceId("");
      await refreshDeviceLists();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setAttaching(false);
    }
  }

  async function detachDevice(device: PondDevice) {
    if (!window.confirm(`Lepaskan perangkat ${device.deviceCode} dari kolam ini? Data registrasi perangkat tidak akan dihapus.`)) return;
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/ponds/${initialPond.id}/devices/${device.id}`,
        { method: "DELETE" }
      );
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal melepaskan perangkat.");
      }
      setMessage("Perangkat berhasil dilepaskan. Perangkat kembali tersedia untuk dihubungkan ke kolam lain.");
      await refreshDeviceLists();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    }
  }

  async function toggleDeviceStatus(device: PondDevice) {
    const nextStatus = !device.isActive;
    const action = nextStatus ? "mengaktifkan" : "menonaktifkan";
    if (!window.confirm(`Yakin ${action} perangkat ${device.deviceCode}? Riwayat telemetry dan aktivitas tetap disimpan.`)) return;

    setUpdatingDeviceId(device.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/ponds/${initialPond.id}/devices/${device.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextStatus }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || `Gagal ${action} perangkat.`);
      }
      setMessage(nextStatus ? "Perangkat berhasil diaktifkan." : "Perangkat berhasil dinonaktifkan. Riwayat tetap dipertahankan.");
      await refreshDeviceLists();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setUpdatingDeviceId(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <Link href="/ponds" className="mb-4 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600">
          <ArrowLeft size={17} /> Kembali ke Daftar Kolam
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Konfigurasi Kolam & Perangkat</h1>
            <p className="mt-1 text-sm text-slate-500">Kelola identitas kolam dan hubungkan perangkat IoT yang sudah terdaftar.</p>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${pondActive ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>
            {pondActive ? "Kolam Aktif" : "Kolam Tidak Aktif"}
          </span>
        </div>
      </section>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {message && <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"><CheckCircle2 size={17} />{message}</div>}

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">1</span>
          <h2 className="font-semibold text-slate-800">Identitas Kolam</h2>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">Identitas / ID Kolam</label>
          <input
            type="text"
            maxLength={100}
            value={pondName}
            onChange={(event) => setPondName(event.target.value)}
            className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          <p className="mt-1 text-xs text-slate-400">ID sistem: {initialPond.id}</p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">Deskripsi Kolam</label>
          <textarea
            value={pondDescription}
            onChange={(event) => setPondDescription(event.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Tuliskan keterangan, jenis budidaya, atau informasi tambahan kolam..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          <p className="mt-1 text-xs text-slate-400">Opsional, maksimal 2.000 karakter.</p>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-4">
          <div>
            <p className="text-sm font-semibold text-slate-800">Status Administrasi Kolam</p>
            <p className="mt-1 text-xs text-slate-500">Mengizinkan atau menghentikan penggunaan kolam di aplikasi.</p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
            {pondActive ? "Aktif" : "Tidak Aktif"}
            <input type="checkbox" checked={pondActive} onChange={(event) => setPondActive(event.target.checked)} className="h-5 w-5 accent-green-600" />
          </label>
        </div>
        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button type="button" onClick={() => void savePond()} disabled={savingPond || !pondName.trim()} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {savingPond ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
            {savingPond ? "Menyimpan..." : "Simpan Identitas Kolam"}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">2</span>
            <div>
              <h2 className="font-semibold text-slate-800">Perangkat Terhubung</h2>
              <p className="mt-1 text-xs text-slate-500">Pilih perangkat yang sebelumnya sudah melakukan registrasi melalui API.</p>
            </div>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">{devices.length} Perangkat</span>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_auto]">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Jenis Perangkat</label>
            <div className="relative">
              <select
                value={selectedDeviceId}
                onChange={(event) => setSelectedDeviceId(event.target.value)}
                className="h-11 w-full appearance-none rounded-lg border border-slate-300 bg-white px-3 pr-10 text-sm outline-none focus:border-blue-500"
              >
                <option value="">Pilih perangkat yang sudah terdaftar</option>
                {availableDevices.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.deviceCode} — {typeLabel(device.type)}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-3 top-3.5 text-slate-400" />
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Daftar diperbarui otomatis. Perangkat yang sudah terhubung ke kolam lain tidak ditampilkan.
            </p>
          </div>
          <div className="flex items-end">
            <button type="button" onClick={() => void attachDevice()} disabled={!selectedDeviceId || attaching} className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {attaching ? <RefreshCw size={15} className="animate-spin" /> : <Cpu size={16} />}
              {attaching ? "Menghubungkan..." : "Hubungkan Perangkat"}
            </button>
          </div>
        </div>

        {availableDevices.length === 0 && (
          <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
            Belum ada perangkat yang menunggu untuk dihubungkan. Nyalakan perangkat dan lakukan registrasi melalui <code>POST /api/iot/devices/register</code>.
          </div>
        )}

        <div className="mt-6 space-y-3">
          {devices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center">
              <Cpu size={30} className="mx-auto text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-700">Belum ada perangkat terhubung.</p>
            </div>
          ) : devices.map((device) => (
            <div key={device.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-600"><Cpu size={20} /></div>
                  <div>
                    <p className="font-semibold text-slate-800">{device.deviceCode}</p>
                    <p className="text-xs text-slate-500">{typeLabel(device.type)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${device.isOnline ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                    {device.isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
                    {device.isOnline ? "Online" : "Offline"}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${device.isActive ? "bg-blue-50 text-blue-700" : "bg-red-50 text-red-700"}`}>
                    {device.isActive ? "Diizinkan" : "Dinonaktifkan"}
                  </span>
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-xs text-slate-500 sm:grid-cols-2">
                <p>Terakhir menerima API: {formatDate(device.lastSeenAt)}</p>
                {device.type === "FEEDER" && device.feederDoseGramsPerThrow && (
                  <p>Takaran per lemparan: {device.feederDoseGramsPerThrow} gram</p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => void detachDevice(device)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <Unlink size={14} /> Lepaskan dari Kolam
                </button>
                <button
                  type="button"
                  onClick={() => void toggleDeviceStatus(device)}
                  disabled={updatingDeviceId === device.id}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${device.isActive ? "border-amber-200 text-amber-700 hover:bg-amber-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`}
                >
                  {updatingDeviceId === device.id ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Power size={14} />
                  )}
                  {updatingDeviceId === device.id ? "Memproses..." : device.isActive ? "Nonaktifkan Perangkat" : "Aktifkan Perangkat"}
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={() => void refreshDeviceLists()} disabled={loadingDevices} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw size={15} className={loadingDevices ? "animate-spin" : ""} /> Refresh Perangkat
          </button>
        </div>
      </section>

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">3</span>
            <h2 className="font-semibold text-slate-800">Ambang Batas Kualitas Air Default</h2>
          </div>
          <p className="mt-2 text-sm text-slate-500">
            Masukkan batas minimum dan maksimum pH, suhu, serta TDS untuk kolam ini. Nilai tersimpan di database dan digunakan sebagai acuan status pada Monitoring Kualitas Air (FR-1).
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {([
            { key: "ph", label: "pH Air", minimum: "phMinimum", maximum: "phMaximum", unit: "pH", hint: "Rentang yang diperbolehkan: 0–14." },
            { key: "temperature", label: "Suhu Air", minimum: "temperatureMinimum", maximum: "temperatureMaximum", unit: "°C", hint: "Masukkan batas suhu dalam derajat Celsius." },
            { key: "tds", label: "TDS Air", minimum: "tdsMinimum", maximum: "tdsMaximum", unit: "mg/L", hint: "Nilai disimpan hingga dua angka desimal." },
          ] as const).map((item) => (
            <div key={item.key} className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-800">{item.label}</h3>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`${item.key}-minimum`} className="mb-1.5 block text-xs font-medium text-slate-600">Minimum ({item.unit})</label>
                  <input
                    id={`${item.key}-minimum`}
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={waterThresholds[item.minimum]}
                    onChange={(event) => setWaterThresholds((current) => ({ ...current, [item.minimum]: event.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label htmlFor={`${item.key}-maximum`} className="mb-1.5 block text-xs font-medium text-slate-600">Maksimum ({item.unit})</label>
                  <input
                    id={`${item.key}-maximum`}
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={waterThresholds[item.maximum]}
                    onChange={(event) => setWaterThresholds((current) => ({ ...current, [item.maximum]: event.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-400">{item.hint}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="max-w-2xl text-xs leading-relaxed text-slate-500">
            Nilai awal: pH 6,5–8,5; suhu 6,5–7,5 °C; TDS 6,5–8,3 mg/L. Perubahan di sini berlaku untuk kolam ini, bukan otomatis mengubah kolam lain.
          </p>
          <button
            type="button"
            onClick={() => void saveWaterThresholds()}
            disabled={savingThresholds}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingThresholds ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
            {savingThresholds ? "Menyimpan..." : "Simpan Ambang Batas"}
          </button>
        </div>
      </section>

      <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <Wifi size={16} className="mt-0.5 shrink-0 text-blue-600" />
        <p>Status Online/Offline dibaca dari Firebase Realtime Database. Perangkat mengirim heartbeat setiap 60 detik; sistem menandainya Offline jika tidak ada heartbeat lebih dari 70 detik dan mengirim notifikasi browser kepada Pengelola Tambak.</p>
      </div>
    </div>
  );
}
