"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";

type UserRole = "ADMIN" | "PENGELOLA";

type UserData = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

type ApiUserData = Omit<UserData, "role"> & {
  // Dibaca sebagai string agar data lama/tidak dikenal dapat dinormalisasi.
  role: string;
};

const inputClass =
  "h-[39px] w-full rounded-md border border-[#c8d2e5] bg-white px-3 text-[13px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100";

function passwordRules(value: string) {
  return [
    value.length >= 12,
    /[A-Z]/.test(value),
    /[a-z]/.test(value),
    /[0-9]/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ];
}

function PasswordStrength({ value }: { value: string }) {
  const rules = passwordRules(value);
  const score = rules.filter(Boolean).length;
  const label = !value
    ? "Belum diisi"
    : score <= 2
      ? "Lemah"
      : score <= 4
        ? "Sedang"
        : "Kuat";
  const color =
    score <= 2
      ? "bg-red-600"
      : score <= 4
        ? "bg-amber-500"
        : "bg-emerald-700";

  return (
    <div className="rounded-lg border border-[#c8d2e5] bg-[#fbfcff] px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-slate-700">
          Tingkat Keamanan:{" "}
          <strong
            className={
              score === 5 ? "text-emerald-700" : "text-slate-600"
            }
          >
            {label}
          </strong>
        </span>
        <span className="text-slate-400">
          12 karakter, huruf kapital, angka &amp; simbol
        </span>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((segment) => (
          <span
            key={segment}
            className={`h-[5px] rounded-full ${
              segment < Math.ceil((score / 5) * 4)
                ? color
                : "bg-slate-200"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

const ROLE_DETAILS: Record<
  UserRole,
  { title: string; features: string[] }
> = {
  ADMIN: {
    title: "Admin",
    features: [
      "Manajemen Akun Pengguna",
      "Pengaturan Kolam & Perangkat",
      "Akses Administrasi",
    ],
  },
  PENGELOLA: {
    title: "Pengelola Tambak",
    features: [
      "Akses Telemetri Real-Time",
      "Konfigurasi Ambang Batas",
      "Disposisi Tindak Lanjut",
      "Rekap Kas Operasional",
      "Pencatatan Aktivitas Lapangan",
      "Eksekusi Peringatan",
      "Input Nota Belanja",
    ],
  },
};

export default function UserEditForm({
  userId,
  currentUserId,
}: {
  userId: string;
  currentUserId: string;
}) {
  const router = useRouter();

  const [user, setUser] = useState<UserData | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<UserRole>("PENGELOLA");
  const [isActive, setIsActive] = useState(true);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isOwnAccount = userId === currentUserId;

  const passwordIsValid = useMemo(
    () =>
      !newPassword ||
      (passwordRules(newPassword).every(Boolean) && newPassword.length <= 72),
    [newPassword],
  );

  const confirmationMatches =
    !newPassword && !confirmPassword
      ? true
      : newPassword.length > 0 && newPassword === confirmPassword;

  useEffect(() => {
    const controller = new AbortController();

    async function loadUser() {
      try {
        const response = await fetch(`/api/users/${userId}`, {
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Gagal mengambil detail akun.");
        }

        const data = result.data as ApiUserData;

        // Hanya dua role yang berlaku di aplikasi.
        // Nilai role selain ADMIN dinormalisasi menjadi PENGELOLA.
        const normalizedUser: UserData = {
          ...data,
          role: data.role === "ADMIN" ? "ADMIN" : "PENGELOLA",
        };

        if (controller.signal.aborted) return;

        setUser(normalizedUser);
        setName(normalizedUser.name);
        setEmail(normalizedUser.email);
        setPhone(normalizedUser.phone ?? "");
        setRole(normalizedUser.role);
        setIsActive(normalizedUser.isActive);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(
          err instanceof Error ? err.message : "Terjadi kesalahan saat memuat akun.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadUser();

    return () => controller.abort();
  }, [userId]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (newPassword || confirmPassword) {
      if (!passwordIsValid) {
        setError("Kata sandi baru harus memenuhi seluruh kriteria keamanan.");
        return;
      }

      if (!confirmationMatches) {
        setError("Konfirmasi kata sandi baru tidak sama.");
        return;
      }
    }

    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        role,
        isActive,
      };

      if (newPassword) {
        payload.newPassword = newPassword;
      }

      const response = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal memperbarui akun.");
      }

      // Simpan notifikasi perubahan akun sebelum kembali ke daftar pengguna.
      try {
        window.sessionStorage.setItem(
          "smartpond:user-updated",
          name.trim(),
        );
      } catch {
        // Jika sessionStorage tidak tersedia, perubahan akun tetap berhasil.
      }

      router.push("/users");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memperbarui akun.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Memuat detail akun pengguna...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm text-red-600">
          {error || "Pengguna tidak ditemukan."}
        </p>
        <Link
          href="/users"
          className="mt-5 inline-flex text-sm font-semibold text-blue-600"
        >
          Kembali ke Daftar Akun
        </Link>
      </div>
    );
  }

  // Akun ADMIN dapat diturunkan menjadi PENGELOLA.
  // Akun PENGELOLA tidak dapat dipromosikan menjadi ADMIN dari form ini.
  const availableRoles: UserRole[] =
    user.role === "ADMIN" ? ["ADMIN", "PENGELOLA"] : ["PENGELOLA"];

  return (
    <form onSubmit={handleSubmit} className="space-y-7">
      {/* BAGIAN 1: IDENTITAS */}
      <section>
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#dce6ff] text-xs font-bold text-blue-700">
            1
          </span>
          <h1 className="text-sm font-semibold text-slate-900">
            Identitas Lengkap
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-x-5 gap-y-5 md:grid-cols-2">
          <label className="block md:col-span-2">
            <span className="mb-2 block text-[13px] font-medium text-slate-800">
              Nama Lengkap <span className="text-red-500">*</span>
            </span>
            <input
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
            <span className="mt-1 block text-[10px] text-slate-500">
              Nama lengkap sesuai KTP / kartu identitas kelompok.
            </span>
          </label>

          <label className="block">
            <span className="mb-2 block text-[13px] font-medium text-slate-800">
              Alamat Email <span className="text-red-500">*</span>
            </span>
            <input
              type="email"
              required
              maxLength={191}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-[13px] font-medium text-slate-800">
              Nomor WhatsApp / Telepon <span className="text-red-500">*</span>
            </span>
            <input
              type="tel"
              required
              minLength={8}
              maxLength={30}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className={inputClass}
            />
          </label>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 md:col-span-2">
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Status Akun
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                {isActive
                  ? "Akun dapat digunakan untuk masuk ke SMART-POND."
                  : "Akun nonaktif tidak dapat masuk ke aplikasi."}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label="Status akun aktif"
              disabled={isOwnAccount}
              onClick={() => setIsActive((current) => !current)}
              className={`relative h-6 w-11 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${
                isActive ? "bg-blue-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
                  isActive ? "left-6" : "left-1"
                }`}
              />
            </button>
          </div>

          {isOwnAccount && (
            <p className="text-[10px] text-amber-700 md:col-span-2">
              Status akun sendiri tidak dapat dinonaktifkan.
            </p>
          )}
        </div>
      </section>

      {/* BAGIAN 2: ROLE */}
      <section>
        <div className="mb-2 flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#dce6ff] text-xs font-bold text-blue-700">
            2
          </span>
          <h2 className="text-sm font-semibold text-slate-900">
            Penetapan Peran Sistem (Role-Based Access){" "}
            <span className="text-red-500">*</span>
          </h2>
        </div>

        <p className="mb-4 text-[11px] text-slate-500">
          SMART-POND hanya memiliki dua role: ADMIN dan PENGELOLA. PENGELOLA
          mencakup kewenangan pengelolaan sekaligus pelaksanaan operasional
          tambak.
        </p>

        <div
          className="grid gap-4 md:grid-cols-2"
          role="radiogroup"
          aria-label="Peran pengguna"
        >
          {availableRoles.map((availableRole) => {
            const detail = ROLE_DETAILS[availableRole];
            const selected = role === availableRole;

            return (
              <button
                key={availableRole}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isOwnAccount}
                onClick={() => setRole(availableRole)}
                className={`min-h-[128px] rounded-xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-70 ${
                  selected
                    ? "border-2 border-blue-600 bg-[#f7f9ff]"
                    : "border-[#c8d2e5] bg-white hover:border-blue-300"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border ${
                      selected ? "border-blue-600" : "border-slate-400"
                    }`}
                  >
                    {selected && (
                      <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                    )}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {detail.title}
                  </span>
                </div>

                <div className="my-3 border-t border-[#dce4f2]" />

                <div className="flex flex-wrap gap-1.5">
                  {detail.features.map((feature) => (
                    <span
                      key={feature}
                      className="rounded border border-[#d5dbe7] bg-white px-2 py-0.5 text-[10px] text-slate-600"
                    >
                      {feature}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {isOwnAccount && (
          <p className="mt-2 text-[10px] text-amber-700">
            Role akun yang sedang digunakan tidak dapat diubah dari halaman ini.
          </p>
        )}
      </section>

      {/* BAGIAN 3: RESET PASSWORD */}
      <section>
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#dce6ff] text-xs font-bold text-blue-700">
            3
          </span>
          <h2 className="text-sm font-semibold text-slate-900">
            Reset Kata Sandi
          </h2>
        </div>

        <p className="mb-4 text-[11px] text-slate-500">
          Kosongkan kedua kolom jika tidak ingin mengatur ulang kata sandi
          pengguna.
        </p>

        <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-[13px] font-medium text-slate-800">
              Kata Sandi Baru
            </span>
            <span className="relative block">
              <LockKeyhole
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type={showPassword ? "text" : "password"}
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="Masukkan kata sandi baru"
                className={`${inputClass} pl-9 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>

          <label className="block">
            <span className="mb-2 block text-[13px] font-medium text-slate-800">
              Konfirmasi Kata Sandi Baru
            </span>
            <span className="relative block">
              <LockKeyhole
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type={showConfirmation ? "text" : "password"}
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Ulangi kata sandi baru"
                className={`${inputClass} pl-9 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmation((value) => !value)}
                aria-label={
                  showConfirmation
                    ? "Sembunyikan konfirmasi"
                    : "Tampilkan konfirmasi"
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {confirmationMatches && newPassword ? (
                  <CheckCircle2 size={16} className="text-emerald-600" />
                ) : showConfirmation ? (
                  <EyeOff size={16} />
                ) : (
                  <Eye size={16} />
                )}
              </button>
            </span>

            {confirmPassword && (
              <span
                className={`mt-1.5 flex items-center gap-1 text-[10px] ${
                  confirmationMatches ? "text-emerald-700" : "text-red-600"
                }`}
              >
                {confirmationMatches ? <CheckCircle2 size={12} /> : null}
                {confirmationMatches
                  ? "Kata sandi cocok."
                  : "Konfirmasi kata sandi belum cocok."}
              </span>
            )}
          </label>

          {newPassword && (
            <div className="md:col-span-2">
              <PasswordStrength value={newPassword} />
            </div>
          )}

          <div className="flex gap-2.5 rounded-lg border border-[#c9d9ff] bg-[#f3f7ff] p-3.5 text-[11px] leading-5 text-slate-700 md:col-span-2">
            <Info size={17} className="mt-0.5 shrink-0 text-blue-600" />
            <p>
              <strong>Kebijakan Sandi Baru:</strong> Jika kata sandi diatur
              ulang, sistem mewajibkan pengguna memperbarui kata sandi tersebut
              pada login berikutnya.
            </p>
          </div>
        </div>
      </section>

      {/* INFORMASI AKUN */}
      <section className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-[11px] leading-5 text-slate-600">
        <p>
          <strong>Dibuat:</strong>{" "}
          {new Date(user.createdAt).toLocaleString("id-ID")}
        </p>
        <p>
          <strong>Login terakhir:</strong>{" "}
          {user.lastLoginAt
            ? new Date(user.lastLoginAt).toLocaleString("id-ID")
            : "Belum pernah login"}
        </p>
        <p>
          <strong>Status penggantian sandi:</strong>{" "}
          {user.mustChangePassword
            ? "Menunggu penggantian kata sandi"
            : "Kata sandi sudah diperbarui"}
        </p>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] pt-6">
        <Link
          href="/users"
          className="inline-flex h-10 items-center rounded-lg border border-[#c8d2e5] px-5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
        >
          Batal &amp; Kembali
        </Link>

        <button
          type="submit"
          disabled={
            saving ||
            !name.trim() ||
            !email.trim() ||
            phone.trim().length < 8 ||
            !confirmationMatches ||
            !passwordIsValid
          }
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0754c9] px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={15} />
          {saving ? "Menyimpan Perubahan..." : "Simpan Perubahan Akun"}
        </button>
      </div>
    </form>
  );
}
