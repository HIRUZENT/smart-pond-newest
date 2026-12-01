"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Plus,
  RefreshCw,
  Save,
  Wifi,
  X,
} from "lucide-react";

type DeviceType = "SENSOR" | "FEEDER";

type DeviceField =
  | "deviceCode"
  | "type"
  | "topic"
  | "endpoint"
  | "tokenId"
  | "isActive";

export type PondDetailInitialData = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  waterQualityThresholds: {
    phMinimum: string;
    phMaximum: string;
    temperatureMinimum: string;
    temperatureMaximum: string;
    tdsMinimum: string;
    tdsMaximum: string;
  };

  devices: {
    id: string;
    name: string;
    deviceCode: string;
    type: DeviceType;
    topic: string | null;
    endpoint: string | null;
    hasToken: boolean;
    isActive: boolean;
    lastSeenAt: string | null;
    feederDoseGramsPerThrow: string | null;
  }[];
};

type DeviceForm = {
  id: string;
  name: string;
  deviceCode: string;
  type: DeviceType;
  topic: string;
  endpoint: string;
  tokenId: string;
  hasToken: boolean;
  isActive: boolean;
  lastSeenAt: string | null;
  feederDoseGramsPerThrow: string | null;
};

function createEmptyDevice(): DeviceForm {
  return {
    id: "new",
    name: "Sensor",
    deviceCode: "",
    type: "SENSOR",
    topic: "",
    endpoint: "",
    tokenId: "",
    hasToken: false,
    isActive: true,
    lastSeenAt: null,
    feederDoseGramsPerThrow: null,
  };
}

function formatDate(value: string | null) {
  if (!value) {
    return "Belum pernah terhubung";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

// ======================================================
// DEVICE EDITOR
// ======================================================

function DeviceEditor({
  device,
  isNew,
  saving,
  connectionMessage,
  onChange,
  onSave,
  onTest,
}: {
  device: DeviceForm;
  isNew: boolean;
  saving: boolean;
  connectionMessage: string;
  onChange: (
    field: DeviceField,
    value: string | boolean
  ) => void;
  onSave: () => void;
  onTest: () => void;
}) {
  return (
    <div className="rounded-xl border border-slate-300 bg-white p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-blue-50 p-2">
            <Cpu size={19} className="text-blue-600" />
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-800">
              {device.type === "SENSOR"
                ? "Sensor"
                : "Auto Feeder"}
            </p>

            <p className="text-xs text-slate-400">
              {isNew
                ? "Perangkat baru"
                : device.deviceCode}
            </p>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={device.isActive}
            onChange={(event) =>
              onChange("isActive", event.target.checked)
            }
            className="h-4 w-4 accent-green-600"
          />

          {device.isActive ? "Aktif" : "Tidak Aktif"}
        </label>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* SERIAL ID */}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Identitas / Serial ID
          </label>

          <input
            type="text"
            value={device.deviceCode}
            onChange={(event) =>
              onChange("deviceCode", event.target.value)
            }
            maxLength={100}
            placeholder="Contoh: AF-KLM001-02"
            className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* DEVICE TYPE */}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Jenis Perangkat
          </label>

          <select
            value={device.type}
            onChange={(event) =>
              onChange(
                "type",
                event.target.value as DeviceType
              )
            }
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500"
          >
            <option value="SENSOR">
              Sensor
            </option>

            <option value="FEEDER">
              Auto Feeder
            </option>
          </select>
        </div>

        {/* TOPIC */}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Topic
          </label>

          <input
            type="text"
            value={device.topic}
            onChange={(event) =>
              onChange("topic", event.target.value)
            }
            maxLength={191}
            placeholder="smartpond/kolam-01/sensor"
            className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* ENDPOINT */}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Endpoint
          </label>

          <input
            type="text"
            value={device.endpoint}
            onChange={(event) =>
              onChange("endpoint", event.target.value)
            }
            maxLength={500}
            placeholder="mqtt.smartpond.id:8883"
            className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* TOKEN */}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Token ID
          </label>

          <input
            type="password"
            value={device.tokenId}
            onChange={(event) =>
              onChange("tokenId", event.target.value)
            }
            maxLength={191}
            autoComplete="new-password"
            placeholder={
              device.hasToken
                ? "Token tersimpan (isi jika ingin mengganti)"
                : "Masukkan Token ID"
            }
            className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />

          {device.hasToken && (
            <p className="mt-1 text-[10px] text-slate-400">
              Token lama tersimpan dan tidak ditampilkan.
            </p>
          )}
        </div>

        {/* TEST CONNECTION */}

        <div className="flex items-end">
          <button
            type="button"
            onClick={onTest}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            <Wifi size={16} />
            Uji Koneksi
          </button>
        </div>
      </div>

      {/* FEEDER DOSE */}

      {device.type === "FEEDER" &&
        device.feederDoseGramsPerThrow && (
          <div className="mt-4 rounded-lg bg-blue-50 px-4 py-3">
            <p className="text-xs text-slate-500">
              Takaran statik per lemparan
            </p>

            <p className="mt-1 font-semibold text-blue-700">
              {device.feederDoseGramsPerThrow} gram
            </p>

            <p className="mt-1 text-[10px] text-slate-500">
              Informasi takaran perangkat, bukan pengaturan
              dosis setiap pengingat.
            </p>
          </div>
        )}

      {/* LAST SEEN */}

      {!isNew && (
        <p className="mt-3 text-xs text-slate-400">
          Terakhir terhubung: {formatDate(device.lastSeenAt)}
        </p>
      )}

      {/* CONNECTION MESSAGE */}

      {connectionMessage && (
        <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-700">
          {connectionMessage}
        </div>
      )}

      {/* SAVE */}

      <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !device.deviceCode.trim()}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <RefreshCw size={15} className="animate-spin" />
          ) : (
            <Save size={15} />
          )}

          {saving
            ? "Menyimpan..."
            : isNew
              ? "Simpan Perangkat"
              : "Simpan Perubahan"}
        </button>
      </div>
    </div>
  );
}

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function PondDetailClient({
  initialPond,
}: {
  initialPond: PondDetailInitialData;
}) {
  const router = useRouter();

  const [toastMessage, setToastMessage] = useState("");
  const [redirecting, setRedirecting] = useState(false);

  // Redirect setelah toast ditampilkan
  useEffect(() => {
    if (!redirecting) return;

    const timer = window.setTimeout(() => {
      router.replace("/ponds");
      router.refresh();
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [redirecting, router]);
  const [pond, setPond] = useState({
    name: initialPond.name,
    description: initialPond.description ?? "",
    isActive: initialPond.isActive,
  });

  const [devices, setDevices] = useState<DeviceForm[]>(
    initialPond.devices.map((device) => ({
      ...device,
      topic: device.topic ?? "",
      endpoint: device.endpoint ?? "",
      tokenId: "",
    }))
  );

  const [newDevice, setNewDevice] =
    useState<DeviceForm | null>(null);

  const [pondSaving, setPondSaving] = useState(false);

  const [deviceSaving, setDeviceSaving] =
    useState<string | null>(null);

  const [pageError, setPageError] = useState("");

  const [connectionMessages, setConnectionMessages] =
    useState<Record<string, string>>({});

  // ====================================================
  // UPDATE POND FORM
  // ====================================================

  function updatePond(
    field: "name" | "description" | "isActive",
    value: string | boolean
  ) {
    setPond((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // ====================================================
  // UPDATE DEVICE FORM
  // ====================================================

  function updateDevice(
    id: string,
    field: DeviceField,
    value: string | boolean
  ) {
    setDevices((current) =>
      current.map((device) =>
        device.id === id
          ? { ...device, [field]: value }
          : device
      )
    );
  }

  function updateNewDevice(
    field: DeviceField,
    value: string | boolean
  ) {
    setNewDevice((current) =>
      current
        ? { ...current, [field]: value }
        : current
    );
  }

  // ====================================================
  // SAVE POND
  // ====================================================

  async function savePond() {
    setPondSaving(true);
    setPageError("");
    setToastMessage("");
    setRedirecting(false);

    try {
      const response = await fetch(
        `/api/ponds/${initialPond.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: pond.name.trim(),
            description: pond.description.trim(),
            isActive: pond.isActive,
          }),
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Gagal menyimpan konfigurasi kolam."
        );
      }

      setPond((current) => ({
        ...current,
        name: json.data.name,
        description: json.data.description ?? "",
        isActive: json.data.isActive,
      }));

      // Tampilkan toast
      setToastMessage(
        "Konfigurasi kolam berhasil disimpan."
      );

      // Aktifkan redirect
      setRedirecting(true);

    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan."
      );
    } finally {
      setPondSaving(false);
    }
  }

  // ====================================================
  // SAVE DEVICE
  // ====================================================

  async function saveDevice(
    device: DeviceForm,
    isNew: boolean
  ) {
    const key = isNew ? "new" : device.id;

    setPageError("");
    setToastMessage("");
    setRedirecting(false);

    try {
      const endpoint = isNew
        ? `/api/ponds/${initialPond.id}/devices`
        : `/api/ponds/${initialPond.id}/devices/${device.id}`;

      const payload = {
        deviceCode: device.deviceCode.trim(),
        type: device.type,
        topic: device.topic.trim(),
        endpoint: device.endpoint.trim(),
        isActive: device.isActive,

        // Token dikirim hanya ketika pengguna mengisi token baru.
        ...(device.tokenId.trim()
          ? { tokenId: device.tokenId.trim() }
          : {}),
      };

      const response = await fetch(endpoint, {
        method: isNew ? "POST" : "PATCH",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify(payload),
      });

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Gagal menyimpan perangkat."
        );
      }

      const saved = json.data;

      const normalized: DeviceForm = {
        id: saved.id,
        name: saved.name,
        deviceCode: saved.deviceCode,
        type: saved.type,
        topic: saved.topic ?? "",
        endpoint: saved.endpoint ?? "",
        tokenId: "",
        hasToken: Boolean(saved.hasToken),
        isActive: saved.isActive,
        lastSeenAt: saved.lastSeenAt
          ? new Date(saved.lastSeenAt).toISOString()
          : null,
        feederDoseGramsPerThrow:
          saved.feederDoseGramsPerThrow?.toString() ?? null,
      };

      if (isNew) {
        setDevices((current) => [
          ...current,
          normalized,
        ]);

        setNewDevice(null);
      } else {
        setDevices((current) =>
          current.map((item) =>
            item.id === device.id ? normalized : item
          )
        );
      }

      setToastMessage(
        isNew
          ? "Perangkat berhasil ditambahkan."
          : "Konfigurasi perangkat berhasil diperbarui."
      );

      setRedirecting(true);

      setConnectionMessages((current) => ({
        ...current,
        [key]: "",
      }));
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan perangkat."
      );
    } finally {
      setDeviceSaving(null);
    }
  }

  // ====================================================
  // TEST CONNECTION
  // ====================================================

  function testConnection(
    device: DeviceForm,
    key: string
  ) {
    if (
      !device.topic.trim() ||
      !device.endpoint.trim() ||
      (!device.hasToken && !device.tokenId.trim())
    ) {
      setConnectionMessages((current) => ({
        ...current,
        [key]:
          "Lengkapi Topic, Endpoint, dan Token ID terlebih dahulu.",
      }));

      return;
    }

    setConnectionMessages((current) => ({
      ...current,
      [key]:
        "Konfigurasi koneksi sudah terisi. Pengujian koneksi langsung memerlukan integrasi MQTT/IoT dari tim perangkat.",
    }));
  }

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="space-y-5">
      {/* SUCCESS TOAST */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-6 top-6 z-[100] flex w-[min(410px,calc(100vw-2rem))] items-start gap-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-xl"
        >
          {/* ICON */}
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2
              size={21}
              className="text-emerald-600"
            />
          </div>

          {/* MESSAGE */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">
                Berhasil disimpan
              </p>

              <span className="shrink-0 text-[11px] text-slate-400">
                Baru saja
              </span>
            </div>

            <p className="mt-1 text-sm leading-5 text-slate-600">
              {toastMessage}
            </p>
          </div>

          {/* CLOSE */}
          <button
            type="button"
            onClick={() => setToastMessage("")}
            aria-label="Tutup notifikasi"
            className="shrink-0 text-slate-400 transition hover:text-slate-700"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* HEADER */}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">

        <Link
          href="/ponds"
          className="mb-4 inline-flex items-center gap-2 text-sm text-slate-500 transition hover:text-blue-600"
        >
          <ArrowLeft size={17} />
          Kembali ke Daftar Kolam
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Konfigurasi Kolam & Perangkat
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Kelola identitas kolam dan konfigurasi
              perangkat yang terhubung.
            </p>
          </div>

          <span
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${pond.isActive
              ? "bg-green-50 text-green-700"
              : "bg-slate-100 text-slate-500"
              }`}
          >
            {pond.isActive ? "Kolam Aktif" : "Kolam Tidak Aktif"}
          </span>
        </div>
      </section>

      {pageError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {pageError}
        </div>
      )}

      {/* POND IDENTITY */}

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
            1
          </span>

          <h2 className="font-semibold text-slate-800">
            Identitas Kolam
          </h2>
        </div>

        {/* NAME */}

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Nama Kolam
          </label>

          <input
            type="text"
            maxLength={100}
            value={pond.name}
            onChange={(event) =>
              updatePond("name", event.target.value)
            }
            className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* DESCRIPTION */}

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Deskripsi
          </label>

          <textarea
            rows={3}
            maxLength={1000}
            value={pond.description}
            onChange={(event) =>
              updatePond("description", event.target.value)
            }
            placeholder="Deskripsi kolam..."
            className="w-full resize-none rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* STATUS */}

        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-4">
          <div>
            <p className="text-sm font-semibold text-slate-800">
              Status Kolam
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Status administrasi kolam dalam sistem.
            </p>
          </div>

          <label className="flex cursor-pointer items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">
              {pond.isActive ? "Aktif" : "Tidak Aktif"}
            </span>

            <input
              type="checkbox"
              checked={pond.isActive}
              onChange={(event) =>
                updatePond("isActive", event.target.checked)
              }
              className="h-5 w-5 accent-green-600"
            />
          </label>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => void savePond()}
            disabled={pondSaving || !pond.name.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {pondSaving ? (
              <RefreshCw size={15} className="animate-spin" />
            ) : (
              <Save size={15} />
            )}

            {pondSaving
              ? "Menyimpan..."
              : "Simpan Identitas Kolam"}
          </button>
        </div>
      </section>

      {/* DEFAULT WATER QUALITY THRESHOLDS */}

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h2 className="font-semibold text-slate-800">Ambang Batas Kualitas Air</h2>
          <p className="mt-1 text-xs text-slate-500">
            Nilai default otomatis untuk kolam ini dan digunakan sebagai acuan awal monitoring.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
            <p className="text-xs font-semibold text-blue-700">pH Air</p>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {initialPond.waterQualityThresholds.phMinimum} – {initialPond.waterQualityThresholds.phMaximum}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Rentang acuan</p>
          </div>
          <div className="rounded-xl border border-green-100 bg-green-50/60 p-4">
            <p className="text-xs font-semibold text-green-700">Suhu Air</p>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {initialPond.waterQualityThresholds.temperatureMinimum} – {initialPond.waterQualityThresholds.temperatureMaximum} °C
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Rentang acuan</p>
          </div>
          <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-4">
            <p className="text-xs font-semibold text-amber-700">TDS Air</p>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {initialPond.waterQualityThresholds.tdsMinimum} – {initialPond.waterQualityThresholds.tdsMaximum} mg/L
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Rentang acuan</p>
          </div>
        </div>
        <p className="text-[11px] text-slate-500">
          Ambang batas yang dikonfigurasi melalui aturan sensor aktif pada Pengingat dapat menimpa batas terkait untuk evaluasi monitoring.
        </p>
      </section>

      {/* DEVICE CONFIGURATION */}

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
              2
            </span>

            <div>
              <h2 className="font-semibold text-slate-800">
                Konfigurasi Perangkat
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Perangkat yang terhubung dengan {pond.name}.
              </p>
            </div>
          </div>

          <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
            {devices.length} Perangkat
          </span>
        </div>

        {/* EXISTING DEVICES */}

        {devices.length === 0 && !newDevice && (
          <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center">
            <Cpu
              size={30}
              className="mx-auto text-slate-400"
            />

            <p className="mt-3 text-sm font-semibold text-slate-700">
              Belum ada perangkat terhubung.
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Tambahkan perangkat untuk menghubungkannya
              dengan kolam ini.
            </p>
          </div>
        )}

        <div className="space-y-4">
          {devices.map((device) => (
            <DeviceEditor
              key={device.id}
              device={device}
              isNew={false}
              saving={deviceSaving === device.id}
              connectionMessage={
                connectionMessages[device.id] ?? ""
              }
              onChange={(field, value) =>
                updateDevice(device.id, field, value)
              }
              onSave={() =>
                void saveDevice(device, false)
              }
              onTest={() =>
                testConnection(device, device.id)
              }
            />
          ))}
        </div>

        {/* NEW DEVICE */}

        {newDevice && (
          <DeviceEditor
            device={newDevice}
            isNew
            saving={deviceSaving === "new"}
            connectionMessage={
              connectionMessages.new ?? ""
            }
            onChange={updateNewDevice}
            onSave={() =>
              void saveDevice(newDevice, true)
            }
            onTest={() =>
              testConnection(newDevice, "new")
            }
          />
        )}

        {/* ADD DEVICE */}

        <button
          type="button"
          disabled={Boolean(newDevice)}
          onClick={() => {
            setNewDevice(createEmptyDevice());
            setPageError("");
            setToastMessage("");
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-blue-200 px-4 text-sm font-medium text-blue-600 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus size={17} />
          Tambah Perangkat
        </button>
      </section>

      {/* INFORMATION */}

      <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <Wifi
          size={16}
          className="mt-0.5 shrink-0 text-blue-600"
        />

        <p>
          Status aktif menunjukkan status administrasi
          perangkat, bukan indikator bahwa perangkat sedang
          online. Histori perangkat tetap disimpan ketika
          perangkat atau kolam dinonaktifkan.
        </p>
      </div>

      {/* FOOTER */}

      <div className="flex flex-wrap justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <Link
          href="/ponds"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
        >
          <ArrowLeft size={16} />
          Batal
        </Link>

        <button
          type="button"
          onClick={() => void savePond()}
          disabled={pondSaving || !pond.name.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
        >
          <Save size={16} />
          Simpan Identitas Kolam
        </button>
      </div>
    </div>
  );
}