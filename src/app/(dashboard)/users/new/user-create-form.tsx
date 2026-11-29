"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  LockKeyhole,
  UserPlus,
} from "lucide-react";

const inputClass =
  "h-[39px] w-full rounded-md border border-[#c8d2e5] bg-white px-3 text-[13px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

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

      <div
        className="mt-2 grid grid-cols-4 gap-1.5"
        aria-label={`Kekuatan password ${label}`}
      >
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

export default function UserCreateForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Halaman ini membuat akun operasional. Role-nya selalu PENGELOLA.
  // Akun ADMIN tidak dibuat melalui form ini.
  const role = "PENGELOLA" as const;

  const passwordIsValid = useMemo(
    () => passwordRules(password).every(Boolean) && password.length <= 72,
    [password],
  );

  const confirmationMatches =
    confirmPassword.length > 0 && password === confirmPassword;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!passwordIsValid) {
      setError("Password harus memenuhi seluruh kriteria keamanan.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          role,
          isActive,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal membuat akun pengguna.");
      }

      // Simpan pesan sementara agar popup tetap muncul setelah kembali ke /users.
      try {
        window.sessionStorage.setItem(
          "smartpond:user-created",
          name.trim(),
        );
      } catch {
        // Jika sessionStorage tidak tersedia, proses pembuatan akun tetap berhasil.
      }

      router.push("/users");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyimpan akun.",
      );
    } finally {
      setSaving(false);
    }
  }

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
              placeholder="Masukkan nama lengkap"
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
              placeholder="nama@email.com"
              autoComplete="email"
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
              placeholder="08xxxxxxxxxx"
              autoComplete="tel"
              className={inputClass}
            />
          </label>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 md:col-span-2">
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Status Akun
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Akun aktif dapat digunakan untuk masuk ke SMART-POND.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label="Status akun aktif"
              onClick={() => setIsActive((current) => !current)}
              className={`relative h-6 w-11 rounded-full transition ${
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
        </div>
      </section>

      {/* BAGIAN 2: ROLE */}
      <section>
        <div className="mb-2 flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#dce6ff] text-xs font-bold text-blue-700">
            2
          </span>
          <h2 className="text-sm font-semibold text-slate-900">
            Peran Sistem (Role-Based Access) <span className="text-red-500">*</span>
          </h2>
        </div>

        <p className="mb-4 text-[11px] text-slate-500">
          Seluruh akun operasional menggunakan satu role, yaitu PENGELOLA.
          Role ini mencakup kewenangan pengelolaan dan pelaksanaan operasional
          tambak.
        </p>

        <div className="rounded-xl border-2 border-blue-600 bg-[#f7f9ff] p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-blue-600">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            </span>
            <span className="text-sm font-semibold text-slate-900">
              Pengelola Tambak
            </span>
            <span className="ml-auto rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-semibold text-blue-700">
              PENGELOLA
            </span>
          </div>

          <div className="my-3 border-t border-[#dce4f2]" />

          <div className="flex flex-wrap gap-1.5">
            {[
              "Akses Telemetri Real-Time",
              "Konfigurasi Ambang Batas",
              "Disposisi Tindak Lanjut",
              "Rekap Kas Operasional",
              "Pencatatan Aktivitas Lapangan",
              "Eksekusi Peringatan",
              "Input Nota Belanja",
            ].map((feature) => (
              <span
                key={feature}
                className="rounded border border-[#d5dbe7] bg-white px-2 py-0.5 text-[10px] text-slate-600"
              >
                {feature}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* BAGIAN 3: PASSWORD */}
      <section>
        <div className="mb-5 flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#dce6ff] text-xs font-bold text-blue-700">
            3
          </span>
          <h2 className="text-sm font-semibold text-slate-900">Kata Sandi</h2>
        </div>

        <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-[13px] font-medium text-slate-800">
              Kata Sandi Awal <span className="text-red-500">*</span>
            </span>
            <span className="relative block">
              <LockKeyhole
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                required
                type={showPassword ? "text" : "password"}
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Masukkan kata sandi awal"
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
              Konfirmasi Kata Sandi Awal <span className="text-red-500">*</span>
            </span>
            <span className="relative block">
              <LockKeyhole
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                required
                type={showConfirmation ? "text" : "password"}
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Ulangi kata sandi awal"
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
                {confirmationMatches ? (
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

          <div className="md:col-span-2">
            <PasswordStrength value={password} />
          </div>

          <div className="flex gap-2.5 rounded-lg border border-[#c9d9ff] bg-[#f3f7ff] p-3.5 text-[11px] leading-5 text-slate-700 md:col-span-2">
            <Info size={17} className="mt-0.5 shrink-0 text-blue-600" />
            <p>
              <strong>Kebijakan Sandi Baru:</strong> Sistem secara otomatis
              mewajibkan pengguna baru untuk memperbarui kata sandi mandiri
              pada saat login pertama kali di aplikasi portal SMART-POND.
            </p>
          </div>
        </div>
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
            !passwordIsValid ||
            !confirmationMatches
          }
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#0754c9] px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <UserPlus size={16} />
          {saving ? "Menyimpan Akun..." : "Daftarkan & Simpan Akun Baru"}
        </button>
      </div>
    </form>
  );
}
