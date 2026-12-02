
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Waves,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import Image from "next/image";


function BrandLogo() {
  return (
    <div className="flex items-center">
      <Image
        src="/logo_smartpond.png"
        alt="SMART-POND Logo"
        width={220}
        height={65}
        priority
        className="h-auto w-[210px] object-contain object-left"
      />
    </div>
  );
}


function GoogleIcon() {
  return (
    <svg
      viewBox="0 0 48 48"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        fill="#FFC107"
        d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-1.9 4.6-4 6v5h6.5c3.9-3.6 6.1-8.8 6.1-14.7Z"
      />
      <path
        fill="#FF3D00"
        d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.5-5c-1.8 1.2-4.1 2-7 2-5.4 0-10-3.6-11.7-8.4H5.6v5.2C9 39.5 16 44 24 44Z"
      />
      <path
        fill="#4CAF50"
        d="M12.3 27.8a12 12 0 0 1 0-7.6V15H5.6a20 20 0 0 0 0 18l6.7-5.2Z"
      />
      <path
        fill="#1976D2"
        d="M24 11.8c3 0 5.8 1 7.9 3.1l5.8-5.8C34.1 5.8 29.5 4 24 4 16 4 9 8.5 5.6 15l6.7 5.2c1.7-4.8 6.3-8.4 11.7-8.4Z"
      />
    </svg>
  );
}

export default function LoginForm() {
  const router = useRouter();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setInfo("");
    setLoading(true);

    const loginIdentifier = identifier.trim();

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          // Mempertahankan kontrak API login sebelumnya.
          email: loginIdentifier,

          // Digunakan jika API mendukung username atau email.
          identifier: loginIdentifier,

          password,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setError(
          result?.message || "Username/email atau password salah."
        );
        return;
      }

      const mustChangePassword =
        result?.data?.mustChangePassword === true;

      if (mustChangePassword) {
        router.replace("/change-password");
      } else {
        router.replace("/monitoring");
      }

      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Silakan coba kembali.");
    } finally {
      setLoading(false);
    }
  }

  function handleGoogleLogin() {
    const googleAuthUrl =
      process.env.NEXT_PUBLIC_GOOGLE_AUTH_URL;

    if (!googleAuthUrl) {
      setError(
        "Login menggunakan Google belum dikonfigurasi."
      );
      return;
    }

    window.location.assign(googleAuthUrl);
  }

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[43.1%_56.9%]">

      {/* =========================================
          LEFT PANEL
      ========================================= */}

      <section className="relative hidden min-h-screen overflow-hidden rounded-r-[32px] bg-gradient-to-br from-[#3978e9] via-[#2053ad] to-[#07182f] px-[52px] py-16 text-white lg:flex lg:flex-col lg:justify-center">

        <div className="relative z-10 max-w-[530px]">

          <div className="mb-5 flex items-center gap-2 text-blue-100">
            <Waves size={23} strokeWidth={2} />

            <span className="text-base font-medium">
              Integrated Aquaculture Platform
            </span>
          </div>

          <h1 className="max-w-[510px] text-[34px] font-bold leading-[1.15] tracking-tight">
            Platform Monitoring
            <br />
            Kualitas Air Kolam
          </h1>

          <p className="mt-5 max-w-[520px] text-[17px] leading-[1.65] text-blue-50">
            Integrasi pemantauan, pencatatan, dan
            visualisasi kondisi kualitas air kolam
            dalam satu platform digital terintegrasi.
          </p>

        </div>

      </section>

      {/* =========================================
          RIGHT PANEL - LOGIN FORM
      ========================================= */}

      <section className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-10 lg:px-12 xl:px-16">

        <div className="w-full max-w-[668px]">

          {/* BRAND LOGO */}

          <div className="mb-8">
            <BrandLogo />
          </div>

          {/* TITLE */}

          <div className="mb-6">

            <h2 className="text-[28px] font-bold tracking-tight text-[#202124]">
              Masuk ke Akun Anda
            </h2>

            <p className="mt-1 text-[15px] leading-6 text-[#55565d]">
              Gunakan username atau email terdaftar dan
              kata sandi untuk mengakses dashboard
              SMART-POND.
            </p>

          </div>

          {/* LOGIN FORM */}

          <form
            onSubmit={handleSubmit}
            className="space-y-7"
          >

            {/* USERNAME / EMAIL */}

            <div>

              <label
                htmlFor="identifier"
                className="mb-2 block text-[15px] font-medium text-[#252525]"
              >
                Username atau Email{" "}
                <span className="text-red-500">*</span>
              </label>

              <input
                id="identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(event) =>
                  setIdentifier(event.target.value)
                }
                placeholder="Masukkan username atau email"
                disabled={loading}
                className="h-12 w-full rounded-lg border border-[#dedede] bg-white px-4 text-sm text-slate-800 outline-none transition placeholder:text-[#a3a3a3] focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              />

            </div>

            {/* PASSWORD */}

            <div>

              <label
                htmlFor="password"
                className="mb-2 block text-[15px] font-medium text-[#252525]"
              >
                Password{" "}
                <span className="text-red-500">*</span>
              </label>

              <div className="relative">

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Masukkan password"
                  disabled={loading}
                  className="h-12 w-full rounded-lg border border-[#dedede] bg-white px-4 pr-12 text-sm text-slate-800 outline-none transition placeholder:text-[#a3a3a3] focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600 transition hover:text-blue-600"
                  aria-label={
                    showPassword
                      ? "Sembunyikan password"
                      : "Tampilkan password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>

              </div>

            </div>

            {/* FORGOT PASSWORD */}

            <div className="-mt-3 flex justify-end">

              <button
                type="button"
                onClick={() =>
                  setInfo(
                    "Untuk reset password, silakan hubungi administrator SMART-POND."
                  )
                }
                className="text-sm font-semibold text-blue-600 transition hover:text-blue-800"
              >
                Lupa Password?
              </button>

            </div>

            {/* ERROR */}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            {/* INFO */}

            {info && (
              <div
                role="status"
                className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700"
              >
                {info}
              </div>
            )}

            {/* LOGIN BUTTON */}

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0866f5] px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >

              {loading ? (
                <>
                  <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  Masuk
                  <ArrowRight size={18} />
                </>
              )}

            </button>

          </form>

          {/* DIVIDER */}

          <div className="my-6 flex items-center gap-4">

            <div className="h-px flex-1 bg-[#dedede]" />

            <span className="text-xs font-medium text-[#555]">
              ATAU
            </span>

            <div className="h-px flex-1 bg-[#dedede]" />

          </div>

          {/* GOOGLE LOGIN */}

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-lg border border-[#dedede] bg-white text-sm font-medium text-[#202124] transition hover:bg-slate-50"
          >
            <GoogleIcon />
            Masuk Menggunakan Google
          </button>

        </div>

      </section>

    </main>
  );
}
