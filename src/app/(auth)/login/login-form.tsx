
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Droplets,
  Waves,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";

export default function LoginForm() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          email,
          password,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.message || "Login gagal.");
        return;
      }

      router.replace(
        result.data.mustChangePassword
          ? "/change-password"
          : "/dashboard"
      );

      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-2">

      {/* LEFT BRAND PANEL */}

      <section className="relative hidden overflow-hidden bg-gradient-to-br from-blue-500 via-blue-800 to-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">

        <div className="relative z-10 flex items-center gap-3">
          <div className="rounded-xl bg-white/15 p-3">
            <div className="flex items-center">
              <Image
                src="/logo_smartpond.png"
                alt="SMART-POND"
                width={260}
                height={75}
                priority
                className="h-auto w-[150px] object-contain"
              />
            </div>
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-wide">
              SMART-POND
            </h1>

            <p className="text-xs text-blue-100">
              Smart Aquaculture Monitoring
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-lg">
          <div className="mb-6 flex items-center gap-2 text-blue-200">
            <Waves size={22} />

            <span className="text-sm font-medium">
              Integrated Aquaculture Platform
            </span>
          </div>

          <h2 className="text-4xl font-bold leading-tight">
            Platform Monitoring
            Kualitas Air Kolam
          </h2>

          <p className="mt-6 max-w-md leading-7 text-blue-100">
            Integrasi pemantauan, pencatatan, dan
            visualisasi kondisi kualitas air kolam
            dalam satu platform digital terintegrasi.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-sm text-blue-200">
          <ShieldCheck size={18} />
          Sistem Monitoring dan Manajemen Tambak
        </div>

        <div className="absolute -bottom-40 -right-20 h-96 w-96 rounded-full border-[40px] border-white/5" />
        <div className="absolute -right-20 -top-20 h-80 w-80 rounded-full bg-blue-400/10 blur-3xl" />

      </section>

      {/* LOGIN FORM */}

      <section className="flex min-h-screen items-center justify-center px-6 py-12">

        <div className="w-full max-w-md">

          <div className="mb-10 lg:hidden">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-600 p-3 text-white">
                <div className="flex items-center">
                  <Image
                    src="/logo_smartpond.png"
                    alt="SMART-POND"
                    width={260}
                    height={75}
                    priority
                    className="h-auto w-[150px] object-contain"
                  />
                </div>
              </div>

              <div>
                <h1 className="font-bold text-slate-900">
                  SMART-POND
                </h1>

                <p className="text-xs text-slate-500">
                  Smart Aquaculture Monitoring
                </p>
              </div>
            </div>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">
              Masuk ke Akun Anda
            </h2>

            <p className="mt-3 text-sm leading-6 text-slate-500">
              Gunakan email terdaftar dan kata sandi
              untuk mengakses dashboard SMART-POND.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Email *
              </label>

              <input
                id="email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Password *
              </label>

              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-lg border border-slate-200 px-4 py-3 pr-12 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Tampilkan password"
                >
                  {showPassword
                    ? <EyeOff size={19} />
                    : <Eye size={19} />
                  }
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <p className="text-xs text-slate-500">
                Lupa password? Hubungi administrator.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Memproses..." : "Masuk ke Dashboard"}
            </button>

          </form>

          <div className="mt-10 border-t border-slate-100 pt-6 text-center">
            <p className="text-xs text-slate-400">
              SMART-POND © {new Date().getFullYear()}
              {" "} | Aquaculture Monitoring System
            </p>
          </div>

        </div>
      </section>
    </main>
  );
}