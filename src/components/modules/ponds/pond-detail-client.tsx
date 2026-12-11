"use client";
import { redirect } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { notifyApp } from "@/lib/app-toast";
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Cpu,
  RefreshCw,
  Save,
  Trash2,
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
};

type Thresholds = {
  phMinimum: number;
  phMaximum: number;
  temperatureMinimum: number;
  temperatureMaximum: number;
  tdsMinimum: number;
  tdsMaximum: number;
};

type ThresholdInputs = {
  phMinimum: string;
  phMaximum: string;
  temperatureMinimum: string;
  temperatureMaximum: string;
  tdsMinimum: string;
  tdsMaximum: string;
};

function parseDecimalInput(value: string): number {
  const normalized = value.trim().replace(",", ".");

  if (!normalized) {
    return Number.NaN;
  }

  return Number(normalized);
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
  const [thresholdInputs, setThresholdInputs] =
    useState<ThresholdInputs>({
      phMinimum: String(initialPond.waterQualityThresholds.phMinimum),
      phMaximum: String(initialPond.waterQualityThresholds.phMaximum),

      temperatureMinimum: String(
        initialPond.waterQualityThresholds.temperatureMinimum
      ),
      temperatureMaximum: String(
        initialPond.waterQualityThresholds.temperatureMaximum
      ),

      tdsMinimum: String(initialPond.waterQualityThresholds.tdsMinimum),
      tdsMaximum: String(initialPond.waterQualityThresholds.tdsMaximum),
    });
  const [devices, setDevices] = useState<PondDevice[]>(initialPond.devices);
  const [availableDevices, setAvailableDevices] = useState<PondDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [savingPond, setSavingPond] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [updatingDeviceId, setUpdatingDeviceId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirmation, setConfirmation] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant?: "danger" | "success";
    onConfirm: () => void;
  } | null>(null);
  const [deletingPond, setDeletingPond] = useState(false);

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
    let active = true;
    let inFlight = false;

    const refreshVisible = async () => {
      if (!active || inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        await refreshDeviceLists();
      } finally {
        inFlight = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshVisible();
    };

    void refreshVisible();
    const timer = window.setInterval(() => void refreshVisible(), 30_000);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshDeviceLists]);

  function updateThreshold<K extends keyof ThresholdInputs>(
    key: K,
    value: string
  ) {
    setThresholdInputs((current) => ({
      ...current,
      [key]: value,
    }));
  }


  async function savePond() {
    setSavingPond(true);
    setError("");
    setMessage("");

    try {
      // =========================================
      // 1. KONVERSI INPUT DESIMAL
      // =========================================

      const thresholds: Thresholds = {
        phMinimum: parseDecimalInput(thresholdInputs.phMinimum),
        phMaximum: parseDecimalInput(thresholdInputs.phMaximum),

        temperatureMinimum: parseDecimalInput(
          thresholdInputs.temperatureMinimum
        ),
        temperatureMaximum: parseDecimalInput(
          thresholdInputs.temperatureMaximum
        ),

        tdsMinimum: parseDecimalInput(thresholdInputs.tdsMinimum),
        tdsMaximum: parseDecimalInput(thresholdInputs.tdsMaximum),
      };

      // =========================================
      // 2. VALIDASI INPUT KOSONG DAN ANGKA
      // =========================================

      const thresholdValues = Object.values(thresholds);

      if (
        thresholdValues.some(
          (value) => !Number.isFinite(value)
        )
      ) {
        throw new Error(
          "Semua nilai ambang batas kualitas air wajib diisi dengan angka yang valid."
        );
      }

      // =========================================
      // 3. VALIDASI RENTANG pH
      // =========================================

      if (
        thresholds.phMinimum < 0 ||
        thresholds.phMaximum > 14
      ) {
        throw new Error(
          "Rentang pH harus berada pada 0–14."
        );
      }

      if (
        thresholds.phMaximum < thresholds.phMinimum
      ) {
        throw new Error(
          "Nilai maksimum pH tidak boleh lebih kecil dari nilai minimum pH."
        );
      }

      // =========================================
      // 4. VALIDASI RENTANG SUHU
      // =========================================

      if (
        thresholds.temperatureMinimum < 0
      ) {
        throw new Error(
          "Nilai minimum suhu tidak boleh negatif."
        );
      }

      if (
        thresholds.temperatureMaximum <
        thresholds.temperatureMinimum
      ) {
        throw new Error(
          "Nilai maksimum suhu tidak boleh lebih kecil dari nilai minimum suhu."
        );
      }

      // =========================================
      // 5. VALIDASI RENTANG TDS
      // =========================================

      if (
        thresholds.tdsMinimum < 0
      ) {
        throw new Error(
          "Nilai minimum TDS tidak boleh negatif."
        );
      }

      if (
        thresholds.tdsMaximum <
        thresholds.tdsMinimum
      ) {
        throw new Error(
          "Nilai maksimum TDS tidak boleh lebih kecil dari nilai minimum TDS."
        );
      }

      // =========================================
      // 6. SIMPAN DATA KE API
      // =========================================

      const response = await fetch(
        `/api/ponds/${initialPond.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: pondName.trim(),
            description: pondDescription.trim(),
            isActive: pondActive,
            waterQualityThresholds: thresholds,
          }),
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Gagal menyimpan konfigurasi kolam."
        );
      }

      // =========================================
      // 7. NOTIFIKASI DAN REDIRECT
      // =========================================

      notifyApp({
        type: "success",
        title: "Kolam berhasil disimpan",
        message:
          "Identitas, status, dan ambang batas kualitas air telah diperbarui.",
      });

      router.replace("/ponds/");

    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan.";

      setError(message);

      notifyApp({
        type: "error",
        title: "Kolam gagal disimpan",
        message,
      });

    } finally {
      setSavingPond(false);
    }
  }


  async function deletePond() {
    setDeletingPond(true);
    setError("");
    try {
      const response = await fetch(`/api/ponds/${initialPond.id}`, {
        method: "DELETE",
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menghapus kolam.");
      }
      notifyApp({
        type: "success",
        title: "Kolam berhasil dihapus",
        message: "Kolam disembunyikan dari website. Data database dan riwayatnya tetap tersimpan.",
      });

      router.replace("/ponds/");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal menghapus kolam.";
      setError(message);
      notifyApp({ type: "error", title: "Kolam gagal dihapus", message });
    } finally {
      setDeletingPond(false);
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
      notifyApp({ type: "success", title: "Perangkat berhasil dihubungkan", message: "Perangkat telah terhubung ke kolam ini." });
      setSelectedDeviceId("");
      await refreshDeviceLists();
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan.";
      setError(message);
      notifyApp({ type: "error", title: "Perangkat gagal dihubungkan", message });
    } finally {
      setAttaching(false);
    }
  }

  async function detachDevice(device: PondDevice) {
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
      notifyApp({ type: "success", title: "Perangkat berhasil dilepaskan", message: "Perangkat kini tersedia untuk dihubungkan ke kolam lain." });
      await refreshDeviceLists();
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan.";
      setError(message);
      notifyApp({ type: "error", title: "Perangkat gagal dilepaskan", message });
    }
  }

  async function toggleDeviceStatus(device: PondDevice) {
    const nextStatus = !device.isActive;
    const action = nextStatus ? "mengaktifkan" : "menonaktifkan";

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
      const message = nextStatus ? "Perangkat berhasil diaktifkan." : "Perangkat berhasil dinonaktifkan. Riwayat tetap dipertahankan.";
      setMessage(message);
      notifyApp({ type: "success", title: "Status perangkat diperbarui", message });
      await refreshDeviceLists();
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan.";
      setError(message);
      notifyApp({ type: "error", title: "Status perangkat gagal diperbarui", message });
    } finally {
      setUpdatingDeviceId(null);
    }
  }

  return (
    <div className="space-y-5 pb-28">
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
            Belum ada perangkat yang menunggu untuk dihubungkan. Nyalakan perangkat dan lakukan registrasi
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
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${device.isOnline
                      ? "bg-emerald-600 text-white"
                      : "bg-red-600 text-white"
                      }`}
                  >
                    {device.isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
                    {device.isOnline ? "Online" : "Offline"}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${device.isActive
                      ? "bg-blue-50 text-blue-700"
                      : "bg-red-50 text-red-700"
                      }`}
                  >
                    {device.isActive ? "Aktif" : "Dinonaktifkan"}
                  </span>
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-xs text-slate-500 sm:grid-cols-2">
                <p>Terakhir menerima API: {formatDate(device.lastSeenAt)}</p>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setConfirmation({
                    title: "Lepaskan perangkat dari kolam?",
                    message: `Perangkat ${device.deviceCode} akan dilepaskan dari kolam ini. Data registrasi perangkat dan riwayatnya tetap tersimpan.`,
                    confirmLabel: "Ya, Lepaskan",
                    onConfirm: () => void detachDevice(device),
                  })}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <Unlink size={14} /> Lepaskan dari Kolam
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmation({
                    title: device.isActive ? "Nonaktifkan perangkat?" : "Aktifkan perangkat?",
                    message: `Perangkat ${device.deviceCode} akan ${device.isActive ? "dinonaktifkan" : "diaktifkan"}. Riwayat telemetry dan aktivitas tetap disimpan.`,
                    confirmLabel: device.isActive ? "Ya, Nonaktifkan" : "Ya, Aktifkan",
                    variant: device.isActive ? "danger" : "success",
                    onConfirm: () => void toggleDeviceStatus(device),
                  })}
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

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">3</span>
          <h2 className="font-semibold text-slate-800">Ambang Batas Kualitas Air Default</h2>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Atur batas minimum dan maksimum pH, suhu, serta TDS untuk kolam ini. Nilai akan digunakan sebagai acuan status pada Monitoring Kualitas Air (FR-1).
        </p>
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">pH Air</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-600">
                Minimum (pH)
                <input
                  type="text"
                  inputMode="decimal"
                  value={thresholdInputs.phMinimum}
                  onChange={(event) =>
                    updateThreshold("phMinimum", event.target.value)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </label>

              <label className="text-xs text-slate-600">
                Maksimum (pH)
                <input
                  type="text"
                  inputMode="decimal"
                  value={thresholdInputs.phMaximum}
                  onChange={(event) =>
                    updateThreshold("phMaximum", event.target.value)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </label>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Rentang yang diperbolehkan: 0–14.</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Suhu Air</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-600">
                Minimum (°C)
                <input
                  type="text"
                  inputMode="decimal"
                  value={thresholdInputs.temperatureMinimum}
                  onChange={(event) =>
                    updateThreshold("temperatureMinimum", event.target.value)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </label>

              <label className="text-xs text-slate-600">
                Maksimum (°C)
                <input
                  type="text"
                  inputMode="decimal"
                  value={thresholdInputs.temperatureMaximum}
                  onChange={(event) =>
                    updateThreshold("temperatureMaximum", event.target.value)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </label>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Masukkan batas suhu dalam derajat Celsius.</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">TDS Air</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-600">
                Minimum (mg/L)
                <input
                  type="text"
                  inputMode="decimal"
                  value={thresholdInputs.tdsMinimum}
                  onChange={(event) =>
                    updateThreshold("tdsMinimum", event.target.value)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </label>

              <label className="text-xs text-slate-600">
                Maksimum (mg/L)
                <input
                  type="text"
                  inputMode="decimal"
                  value={thresholdInputs.tdsMaximum}
                  onChange={(event) =>
                    updateThreshold("tdsMaximum", event.target.value)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </label>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Nilai disimpan hingga dua angka desimal.</p>
          </div>
        </div>
      </section>

      <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <Wifi size={16} className="mt-0.5 shrink-0 text-blue-600" />
        <p>Status Online/Offline dibaca dari Firebase Realtime Database. Perangkat mengirim heartbeat setiap 60 detik; sistem menandainya Offline jika tidak ada heartbeat lebih dari 70 detik dan mengirim notifikasi kepada Pengelola Tambak.</p>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_14px_rgba(15,23,42,0.06)] backdrop-blur lg:left-[264px] sm:px-6">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3">
          <Link href="/ponds" className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-500 hover:bg-slate-100">
            <ArrowLeft size={16} /> Batal
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmation({
                title: "Hapus kolam?",
                message: `Kolam ${initialPond.name} akan disembunyikan dari website. Data kolam di database, perangkat, dan riwayat operasional tetap disimpan.`,
                confirmLabel: "Ya, Hapus Kolam",
                onConfirm: () => void deletePond(),
              })}
              disabled={deletingPond || savingPond}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Trash2 size={16} /> {deletingPond ? "Menghapus..." : "Hapus Kolam"}
            </button>
            <button
              type="button"
              onClick={() => void savePond()}
              disabled={savingPond || deletingPond || !pondName.trim()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingPond ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
              {savingPond ? "Menyimpan..." : "Simpan Kolam"}
            </button>
          </div>
        </div>
      </div>

      {confirmation && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/45 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="pond-confirm-title" className="w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-2xl">
            <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-full ${confirmation.variant === "success" ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"}`}>
              {confirmation.variant === "success" ? <Power size={22} /> : <AlertTriangle size={22} />}
            </div>
            <h2 id="pond-confirm-title" className="text-lg font-bold text-slate-900">{confirmation.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{confirmation.message}</p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" disabled={deletingPond} onClick={() => setConfirmation(null)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50">Batal</button>
              <button
                type="button"
                disabled={deletingPond}
                onClick={() => {
                  if (!confirmation) return;
                  const action = confirmation.onConfirm;
                  setConfirmation(null);
                  action();
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${confirmation.variant === "success" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-700 hover:bg-red-800"}`}
              >
                {confirmation.variant === "success" ? <Power size={15} /> : <Trash2 size={15} />} {confirmation.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}