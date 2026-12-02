
"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  Loader2,
} from "lucide-react";

const passwordRules = [
  {
    label: "Minimal 12 karakter",
    test: (value: string) => value.length >= 12,
  },
  {
    label: "Huruf besar & kecil",
    test: (value: string) =>
      /[A-Z]/.test(value) && /[a-z]/.test(value),
  },
  {
    label: "Minimal 1 angka",
    test: (value: string) => /[0-9]/.test(value),
  },
  {
    label: "Simbol unik (!@#$%)",
    test: (value: string) => /[^A-Za-z0-9]/.test(value),
  },
];

export default function ChangePasswordForm({
  userName,
  mustChangePassword,
}: {
  userName: string;
  mustChangePassword: boolean;
}) {
  const router = useRouter();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrentPassword, setShowCurrentPassword] =
    useState(false);
  const [showNewPassword, setShowNewPassword] =
    useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [logoutOthers, setLogoutOthers] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const completedRules = passwordRules.filter((rule) =>
    rule.test(newPassword)
  );

  const passwordScore = completedRules.length;

  const passwordIsValid = passwordScore === 4;

  const confirmationMatches =
    confirmPassword.length > 0 &&
    newPassword === confirmPassword;
  function BrandLogo() {
    return (
      <div className="flex items-center">
        <Image
          src="/logo_smartpond.svg"
          alt="SMART-POND Logo"
          width={220}
          height={65}
          priority
          className="h-auto w-[210px] object-contain object-left"
        />
      </div>
    );
  }
  const passwordStrength =
    !newPassword
      ? "Belum diisi"
      : passwordScore <= 1
        ? "Lemah"
        : passwordScore <= 3
          ? "Sedang"
          : "Kuat";

  const strengthColor =
    passwordScore <= 1
      ? "bg-red-600"
      : passwordScore <= 3
        ? "bg-amber-500"
        : "bg-emerald-700";

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");

    if (!passwordIsValid) {
      setError(
        "Kata sandi baru belum memenuhi seluruh kriteria keamanan."
      );
      return;
    }

    if (!confirmationMatches) {
      setError("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          logoutOthers,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(
          result.message || "Gagal mengubah kata sandi."
        );
        return;
      }

      router.replace("/monitoring");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "h-[48px] w-full rounded-lg border border-[#d8dce5] bg-white px-4 text-[14px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <main className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-[43.15%_56.85%]">

      {/* =========================================
          PANEL KIRI - BRANDING SMART-POND
      ========================================= */}

      <section className="
        relative hidden min-h-screen overflow-hidden
        rounded-r-[32px]
        bg-gradient-to-br from-[#3679ec] via-[#174ca9] to-[#071a38]
        px-10 lg:flex lg:items-center
        xl:px-[52px]
      ">

        {/* Dekorasi Background */}

        <div className="
          pointer-events-none absolute -left-32 -top-32
          h-[420px] w-[420px] rounded-full
          bg-blue-400/20 blur-[100px]
        " />

        <div className="
          pointer-events-none absolute -bottom-40 -right-20
          h-[450px] w-[450px] rounded-full
          bg-cyan-400/10 blur-[110px]
        " />

        {/* Konten Branding */}

        <div className="relative z-10 max-w-[530px]">

          <h2 className="
            text-[30px] font-bold leading-[1.2]
            tracking-tight text-white
            xl:text-[32px]
          ">
            Platform Monitoring
            <br />
            Kualitas Air Kolam
          </h2>

          <p className="
            mt-5 max-w-[510px]
            text-[15px] leading-[26px]
            text-white/95
            xl:text-[16px]
          ">
            Integrasi pemantauan, pencatatan, dan
            visualisasi kondisi kualitas air kolam
            dalam satu platform digital terintegrasi.
          </p>

        </div>

      </section>

      {/* =========================================
          PANEL KANAN - FORM PEMBARUAN PASSWORD
      ========================================= */}

      <section className="
        flex min-h-screen items-center justify-center
        bg-white px-6 py-12
        sm:px-10
        lg:px-12
        xl:px-[100px]
      ">

        <div className="w-full max-w-[668px]">

          {/* LOGO */}

          <div className="mb-8 flex items-center">

            <BrandLogo />


          </div>

          {/* JUDUL */}

          <div className="mb-7">

            <h1 className="
              text-[27px] font-semibold
              tracking-tight text-[#202124]
              sm:text-[28px]
            ">
              Pembaruan Kata Sandi
            </h1>

            <p className="
              mt-1.5 text-[15px]
              leading-[24px] text-[#50515a]
            ">
              Ganti sandi sementara yang diberikan
              oleh pengurus kelompok dengan kata sandi
              pribadi Anda yang aman.
            </p>

          </div>

          {/* FORM */}

          <form
            onSubmit={handleSubmit}
            className="space-y-7"
          >

            {/* KATA SANDI AWAL */}

            <div>

              <label className="
                mb-2 block text-[15px]
                font-medium text-[#202124]
              ">
                Kata Sandi Awal / Sementara
                <span className="text-red-500"> *</span>
              </label>

              <div className="relative">

                <input
                  type={showCurrentPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) =>
                    setCurrentPassword(e.target.value)
                  }
                  placeholder="Masukkan kata sandi sementara"
                  className={`${inputClass} pr-12`}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowCurrentPassword((value) => !value)
                  }
                  aria-label={
                    showCurrentPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  className="
                    absolute right-4 top-1/2
                    -translate-y-1/2
                    text-slate-500 hover:text-slate-800
                  "
                >
                  {showCurrentPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>

              </div>

            </div>

            {/* KATA SANDI BARU */}

            <div>

              <label className="
                mb-2 block text-[15px]
                font-medium text-[#202124]
              ">
                Kata Sandi Baru
                <span className="text-red-500"> *</span>
              </label>

              <div className="relative">

                <input
                  type={showNewPassword ? "text" : "password"}
                  required
                  minLength={12}
                  maxLength={72}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) =>
                    setNewPassword(e.target.value)
                  }
                  placeholder="Masukkan kata sandi baru"
                  className={`${inputClass} pr-12`}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowNewPassword((value) => !value)
                  }
                  aria-label={
                    showNewPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  className="
                    absolute right-4 top-1/2
                    -translate-y-1/2
                    text-slate-500 hover:text-slate-800
                  "
                >
                  {showNewPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>

              </div>

              {/* PASSWORD STRENGTH */}

              {newPassword && (
                <div className="mt-5">

                  <div className="
                    mb-2 flex items-center
                    justify-between gap-3
                    text-[12px]
                  ">

                    <span className="text-slate-600">
                      Tingkat Keamanan Sandi:
                    </span>

                    <span className={`
                      font-semibold
                      ${passwordScore === 4
                        ? "text-emerald-700"
                        : passwordScore >= 2
                          ? "text-amber-600"
                          : "text-red-600"
                      }
                    `}>
                      {passwordStrength}
                    </span>

                  </div>

                  {/* PROGRESS BAR */}

                  <div className="grid grid-cols-4 gap-1.5">

                    {[0, 1, 2, 3].map((segment) => (
                      <div
                        key={segment}
                        className={`
                          h-[6px] rounded-full transition-colors
                          ${segment < passwordScore
                            ? strengthColor
                            : "bg-slate-200"
                          }
                        `}
                      />
                    ))}

                  </div>

                  {/* DAFTAR PERSYARATAN */}

                  <div className="
                    mt-5 grid grid-cols-1
                    gap-x-5 gap-y-2
                    sm:grid-cols-2
                  ">

                    {passwordRules.map((rule) => {
                      const passed = rule.test(newPassword);

                      return (
                        <div
                          key={rule.label}
                          className={`
                            flex items-center gap-2
                            text-[12px]
                            ${passed
                              ? "text-emerald-700"
                              : "text-slate-400"
                            }
                          `}
                        >

                          <CheckCircle2
                            size={13}
                            className="shrink-0"
                            fill={passed ? "currentColor" : "none"}
                            color={passed ? "currentColor" : "currentColor"}
                            stroke={passed ? "white" : "currentColor"}
                          />

                          <span>{rule.label}</span>

                        </div>
                      );
                    })}

                  </div>

                </div>
              )}

            </div>

            {/* KONFIRMASI PASSWORD */}

            <div>

              <label className="
                mb-2 block text-[15px]
                font-medium text-[#202124]
              ">
                Konfirmasi Kata Sandi Baru
                <span className="text-red-500"> *</span>
              </label>

              <div className="relative">

                <input
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  minLength={12}
                  maxLength={72}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) =>
                    setConfirmPassword(e.target.value)
                  }
                  placeholder="Ulangi kata sandi baru"
                  className={`
                    ${inputClass}
                    pr-12
                    ${confirmPassword && !confirmationMatches
                      ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                      : ""
                    }
                  `}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword((value) => !value)
                  }
                  aria-label={
                    showConfirmPassword
                      ? "Sembunyikan konfirmasi"
                      : "Tampilkan konfirmasi"
                  }
                  className="
                    absolute right-4 top-1/2
                    -translate-y-1/2
                    text-slate-500 hover:text-slate-800
                  "
                >
                  {confirmationMatches ? (
                    <CheckCircle2
                      size={19}
                      className="text-emerald-600"
                    />
                  ) : showConfirmPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>

              </div>

              {confirmPassword && (
                <p className={`
                  mt-2 text-[12px]
                  ${confirmationMatches
                    ? "text-emerald-700"
                    : "text-red-600"
                  }
                `}>
                  {confirmationMatches
                    ? "Sandi cocok dan siap disimpan."
                    : "Konfirmasi kata sandi belum cocok."}
                </p>
              )}

            </div>

            {/* LOGOUT PERANGKAT LAIN */}

            <label className="
              flex cursor-pointer items-start
              gap-2.5 text-[12px]
              leading-5 text-slate-600
            ">

              <input
                type="checkbox"
                checked={logoutOthers}
                onChange={(e) =>
                  setLogoutOthers(e.target.checked)
                }
                className="
                  mt-0.5 h-[18px] w-[18px]
                  shrink-0 accent-blue-600
                "
              />

              <span>
                Keluarkan sesi aktif dari perangkat lain
                untuk menjamin privasi akun tambak ini.
              </span>

            </label>

            {/* ERROR MESSAGE */}

            {error && (
              <div
                role="alert"
                className="
                  rounded-lg border border-red-200
                  bg-red-50 px-4 py-3
                  text-[13px] leading-5 text-red-700
                "
              >
                {error}
              </div>
            )}

            {/* SUBMIT BUTTON */}

            <button
              type="submit"
              disabled={
                loading ||
                !currentPassword ||
                !passwordIsValid ||
                !confirmationMatches
              }
              className="
                flex h-[49px] w-full
                items-center justify-center gap-2
                rounded-lg bg-[#0862ed]
                px-5 text-[14px] font-semibold
                text-white transition
                hover:bg-blue-700
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >

              {loading ? (
                <>
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                  Menyimpan Kata Sandi...
                </>
              ) : (
                <>
                  <ShieldCheck size={18} />
                  Simpan Sandi Baru & Masuk ke Dashboard
                  <ArrowRight size={18} />
                </>
              )}

            </button>

          </form>

        </div>

      </section>

    </main>
  );
}
