"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Save,
  ShieldCheck,
  UserRound,
} from "lucide-react";

type SettingsUser = {
  name: string;
  email: string;
  phone: string | null;
  role: "ADMIN" | "PENGELOLA";
};

const inputClass =
  "mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const passwordRules = [
  { label: "Minimal 12 karakter", test: (value: string) => value.length >= 12 },
  { label: "Mengandung huruf besar dan kecil", test: (value: string) => /[A-Z]/.test(value) && /[a-z]/.test(value) },
  { label: "Mengandung minimal satu angka", test: (value: string) => /[0-9]/.test(value) },
  { label: "Mengandung minimal satu simbol", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
  { label: "Maksimal 72 byte", test: (value: string) => new TextEncoder().encode(value).length <= 72 },
];

export default function SettingsForm({ user }: { user: SettingsUser }) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const passedRules = passwordRules.filter((rule) => rule.test(newPassword));
  const passwordValid = passedRules.length === passwordRules.length;
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError("");
    setProfileMessage("");

    if (name.trim().length < 2) {
      setProfileError("Nama minimal 2 karakter.");
      return;
    }
    if (phone.trim() && phone.trim().length < 8) {
      setProfileError("Nomor telepon minimal 8 karakter.");
      return;
    }

    setProfileLoading(true);
    try {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name, email, phone }),
      });
      const result = await response.json();
      if (!response.ok) {
        setProfileError(result.message || "Gagal memperbarui profil.");
        return;
      }
      setProfileMessage("Profil berhasil diperbarui.");
      router.refresh();
    } catch {
      setProfileError("Tidak dapat terhubung ke server.");
    } finally {
      setProfileLoading(false);
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    setPasswordMessage("");

    if (!passwordValid) {
      setPasswordError("Password baru belum memenuhi seluruh ketentuan keamanan.");
      return;
    }
    if (!passwordsMatch) {
      setPasswordError("Konfirmasi password baru tidak cocok.");
      return;
    }

    setPasswordLoading(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          logoutOthers: true,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setPasswordError(result.message || "Gagal mengubah password.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Password berhasil diperbarui. Sesi login di perangkat lain telah diakhiri.");
      router.refresh();
    } catch {
      setPasswordError("Tidak dapat terhubung ke server.");
    } finally {
      setPasswordLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600">Akun Saya</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Pengaturan</h1>
        <p className="mt-1 text-sm text-slate-500">Kelola informasi profil dan keamanan akun SMART-POND.</p>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><UserRound size={19} /></span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Profil Pengguna</h2>
            <p className="mt-0.5 text-xs text-slate-500">Perbarui nama, email, dan nomor telepon akun.</p>
          </div>
        </div>

        <form onSubmit={saveProfile} className="space-y-5 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Nama Lengkap</span>
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={120} autoComplete="name" />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Alamat Email</span>
              <input className={inputClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={191} autoComplete="email" />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Nomor Telepon</span>
              <input className={inputClass} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} minLength={phone ? 8 : undefined} maxLength={30} autoComplete="tel" placeholder="Masukkan nomor telepon (opsional)" />
            </label>
            <div className="rounded-lg bg-slate-50 px-3.5 py-3 sm:col-span-2">
              <p className="text-[11px] text-slate-500">Peran akun</p>
              <p className="mt-0.5 text-sm font-medium text-slate-800">{user.role === "ADMIN" ? "Admin" : "Pengelola Tambak"}</p>
              <p className="mt-1 text-[11px] text-slate-500">Peran akun dikelola oleh administrator dan tidak dapat diubah dari halaman ini.</p>
            </div>
          </div>

          {profileError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">{profileError}</p>}
          {profileMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700">{profileMessage}</p>}

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button type="submit" disabled={profileLoading || !name.trim() || !email.trim()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {profileLoading ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              {profileLoading ? "Menyimpan..." : "Simpan Profil"}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><ShieldCheck size={19} /></span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Keamanan Akun</h2>
            <p className="mt-0.5 text-xs text-slate-500">Ganti password untuk menjaga keamanan akun.</p>
          </div>
        </div>

        <form onSubmit={changePassword} className="space-y-4 p-5">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Password Saat Ini</span>
            <span className="relative block">
              <input className={`${inputClass} pr-11`} type={showPasswords ? "text" : "password"} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required autoComplete="current-password" />
              <button type="button" onClick={() => setShowPasswords((value) => !value)} aria-label={showPasswords ? "Sembunyikan password" : "Tampilkan password"} className="absolute right-3 top-1/2 mt-[0.35rem] -translate-y-1/2 text-slate-400 hover:text-slate-700">{showPasswords ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </span>
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Password Baru</span>
              <input className={inputClass} type={showPasswords ? "text" : "password"} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={12} maxLength={72} autoComplete="new-password" />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Konfirmasi Password Baru</span>
              <input className={inputClass} type={showPasswords ? "text" : "password"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={12} maxLength={72} autoComplete="new-password" />
              {confirmPassword && <span className={`mt-1 inline-flex items-center gap-1 text-[11px] ${passwordsMatch ? "text-emerald-700" : "text-red-600"}`}>{passwordsMatch ? <CheckCircle2 size={12} /> : null}{passwordsMatch ? "Password cocok." : "Password belum cocok."}</span>}
            </label>
          </div>

          {newPassword && (
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="mb-2 text-[11px] font-semibold text-slate-700">Ketentuan password</p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {passwordRules.map((rule) => {
                  const passed = rule.test(newPassword);
                  return <p key={rule.label} className={`flex items-center gap-1.5 text-[11px] ${passed ? "text-emerald-700" : "text-slate-500"}`}>
                    <CheckCircle2 size={13} />{rule.label}
                  </p>;
                })}
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3.5 py-3 text-[11px] leading-5 text-slate-600">
            <KeyRound size={15} className="mt-0.5 shrink-0 text-blue-600" />
            <p>Setelah password berhasil diganti, sesi akun pada perangkat lain akan diakhiri. Sesi yang sedang digunakan tetap aktif.</p>
          </div>

          {passwordError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">{passwordError}</p>}
          {passwordMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700">{passwordMessage}</p>}

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button type="submit" disabled={passwordLoading || !currentPassword || !passwordValid || !passwordsMatch} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {passwordLoading ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
              {passwordLoading ? "Memperbarui..." : "Ubah Password"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
