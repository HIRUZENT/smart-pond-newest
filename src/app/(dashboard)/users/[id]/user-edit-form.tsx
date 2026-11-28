
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  UserRound,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

type UserData = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "ADMIN" | "PENGELOLA";
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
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
  const [role, setRole] = useState<"ADMIN" | "PENGELOLA">(
    "PENGELOLA"
  );
  const [isActive, setIsActive] = useState(true);
  const [newPassword, setNewPassword] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isOwnAccount = userId === currentUserId;

  useEffect(() => {
    let cancelled = false;

    async function loadUser() {
      try {
        const response = await fetch(`/api/users/${userId}`, {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Gagal mengambil akun");
        }

        if (cancelled) return;

        const data: UserData = result.data;

        setUser(data);
        setName(data.name);
        setEmail(data.email);
        setPhone(data.phone ?? "");
        setRole(data.role);
        setIsActive(data.isActive);

      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadUser();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        name,
        email,
        phone: phone || null,
        role,
        isActive,
      };

      if (newPassword.trim()) {
        payload.newPassword = newPassword;
      }

      const response = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Gagal memperbarui akun"
        );
      }

      router.push("/users");
      router.refresh();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan."
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:bg-slate-100";

  if (loading) {
    return (
      <div className="rounded-xl border bg-white p-12 text-center text-sm text-slate-500">
        Memuat detail pengguna...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-xl border bg-white p-10 text-center">
        <p className="text-red-600">
          {error || "Pengguna tidak ditemukan."}
        </p>

        <Link
          href="/users"
          className="mt-5 inline-block text-sm font-semibold text-blue-600"
        >
          Kembali
        </Link>
      </div>
    );
  }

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
          Detail Akun Pengguna
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Perbarui identitas dan hak akses pengguna.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-7 rounded-xl border border-slate-200 bg-white p-6 md:p-8"
      >

        {/* IDENTITAS */}

        <section>
          <div className="mb-5 flex items-center gap-3">
            <UserRound className="text-blue-600" size={23} />

            <h2 className="font-bold text-slate-900">
              Identitas Lengkap
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2">

            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-semibold">
                Nama Lengkap *
              </label>

              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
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
                className={inputClass}
              />
            </div>

          </div>
        </section>

        <div className="border-t border-slate-100" />

        {/* ROLE */}

        <section>
          <div className="mb-5 flex items-center gap-3">
            <ShieldCheck className="text-blue-600" size={23} />

            <h2 className="font-bold text-slate-900">
              Penetapan Peran Sistem
            </h2>
          </div>

          <select
            value={role}
            disabled={isOwnAccount}
            onChange={(e) =>
              setRole(e.target.value as "ADMIN" | "PENGELOLA")
            }
            className={inputClass}
          >
            <option value="ADMIN">Administrator</option>
            <option value="PENGELOLA">Pengelola Tambak</option>
          </select>

          {isOwnAccount && (
            <p className="mt-2 text-xs text-orange-600">
              Role akun yang sedang digunakan tidak dapat diubah di sini.
            </p>
          )}
        </section>

        <div className="border-t border-slate-100" />

        {/* PASSWORD RESET */}

        <section>
          <div className="mb-4 flex items-center gap-3">
            <RefreshCw className="text-blue-600" size={21} />

            <h2 className="font-bold text-slate-900">
              Reset Kata Sandi
            </h2>
          </div>

          <label className="mb-2 block text-sm font-semibold">
            Kata Sandi Baru
          </label>

          <input
            type="password"
            minLength={10}
            maxLength={72}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Kosongkan jika tidak ingin mereset"
            className={inputClass}
          />

          <p className="mt-2 text-xs leading-5 text-slate-500">
            Jika diisi, pengguna akan diminta mengganti
            password tersebut saat login berikutnya.
          </p>
        </section>

        <div className="border-t border-slate-100" />

        {/* STATUS */}

        <section className="space-y-4">

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={isActive}
              disabled={isOwnAccount}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />

            <span className="text-sm font-semibold text-slate-700">
              Akun aktif
            </span>
          </label>

          {isOwnAccount && (
            <p className="text-xs text-orange-600">
              Status akun sendiri tidak dapat dinonaktifkan melalui halaman ini.
            </p>
          )}

          <div className="rounded-lg bg-slate-50 p-4 text-xs leading-6 text-slate-600">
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
          </div>

        </section>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-6">

          <Link
            href="/users"
            className="rounded-lg border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600"
          >
            Batal
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>

        </div>

      </form>
    </div>
  );
}
