
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  UserPlus,
  ShieldCheck,
} from "lucide-react";

export default function UserCreateForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"ADMIN" | "PENGELOLA">(
    "PENGELOLA"
  );
  const [isActive, setIsActive] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          phone: phone || null,
          password,
          role,
          isActive,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Gagal membuat akun");
      }

      router.push(`/users/${result.data.id}`);
      router.refresh();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan."
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100";

  return (
    <div className="mx-auto max-w-4xl space-y-6">

      <Link
        href="/users"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600"
      >
        <ArrowLeft size={17} />
        Kembali ke Daftar Pengguna
      </Link>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Tambah Akun Pengguna
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Lengkapi identitas dan hak akses pengguna baru.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-7 rounded-xl border border-slate-200 bg-white p-6 md:p-8"
      >

        {/* IDENTITAS */}

        <section>
          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
              <UserPlus size={21} />
            </div>

            <div>
              <h2 className="font-bold text-slate-900">
                Identitas Lengkap
              </h2>

              <p className="text-xs text-slate-500">
                Informasi dasar pengguna.
              </p>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">

            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-semibold">
                Nama Lengkap *
              </label>

              <input
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Masukkan nama lengkap"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Alamat Email *
              </label>

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Nomor WhatsApp / Telepon
              </label>

              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className={inputClass}
              />
            </div>

          </div>
        </section>

        <div className="border-t border-slate-100" />

        {/* ROLE */}

        <section>
          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-lg bg-purple-50 p-2.5 text-purple-600">
              <ShieldCheck size={21} />
            </div>

            <div>
              <h2 className="font-bold text-slate-900">
                Penetapan Peran Sistem
              </h2>

              <p className="text-xs text-slate-500">
                Tentukan hak akses pengguna.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">

            <label
              className={`cursor-pointer rounded-xl border p-5 transition ${
                role === "PENGELOLA"
                  ? "border-blue-500 bg-blue-50"
                  : "border-slate-200 hover:border-blue-300"
              }`}
            >
              <input
                type="radio"
                name="role"
                value="PENGELOLA"
                checked={role === "PENGELOLA"}
                onChange={() => setRole("PENGELOLA")}
                className="accent-blue-600"
              />

              <h3 className="mt-3 font-bold text-slate-900">
                Pengelola Tambak
              </h3>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                Mengakses monitoring, pengingat,
                aktivitas operasional, dan persediaan.
              </p>
            </label>

            <label
              className={`cursor-pointer rounded-xl border p-5 transition ${
                role === "ADMIN"
                  ? "border-blue-500 bg-blue-50"
                  : "border-slate-200 hover:border-blue-300"
              }`}
            >
              <input
                type="radio"
                name="role"
                value="ADMIN"
                checked={role === "ADMIN"}
                onChange={() => setRole("ADMIN")}
                className="accent-blue-600"
              />

              <h3 className="mt-3 font-bold text-slate-900">
                Administrator
              </h3>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                Memiliki akses administrasi akun,
                kolam, perangkat, dan fitur pengelolaan.
              </p>
            </label>

          </div>
        </section>

        <div className="border-t border-slate-100" />

        {/* PASSWORD */}

        <section>
          <h2 className="font-bold text-slate-900">
            Kata Sandi Awal
          </h2>

          <p className="mb-5 mt-1 text-xs text-slate-500">
            Password sementara untuk login pertama.
          </p>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Password Awal *
            </label>

            <input
              type="password"
              required
              minLength={10}
              maxLength={72}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 10 karakter"
              className={inputClass}
            />

            <p className="mt-2 text-xs text-slate-500">
              Harus mengandung huruf besar, huruf kecil,
              dan angka.
            </p>
          </div>
        </section>

        <div className="border-t border-slate-100" />

        {/* STATUS */}

        <section>
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />

            <span className="text-sm font-semibold text-slate-700">
              Aktifkan akun setelah dibuat
            </span>
          </label>
        </section>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* ACTIONS */}

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-6">

          <Link
            href="/users"
            className="rounded-lg border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Batal
          </Link>

          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {loading ? "Menyimpan..." : "Daftarkan & Simpan Akun"}
          </button>

        </div>

      </form>
    </div>
  );
}
