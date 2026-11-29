"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Search, Users } from "lucide-react";
import UserCreatedToast from "./user-created-toast";
type UserRole = "ADMIN" | "PENGELOLA";
type RoleFilter = "" | UserRole;

type UserRecord = {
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

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type Summary = {
  all: number;
  admin: number;
  pengelola: number;
};

const EMPTY_SUMMARY: Summary = { all: 0, admin: 0, pengelola: 0 };
const PAGE_SIZE = 6;

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

function roleLabel(role: UserRole) {
  if (role === "ADMIN") return "Admin";
  return "Pengelola Tambak";
}

export default function UsersClient() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleFilter>("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
    });
    if (search.trim()) params.set("search", search.trim());
    if (role) params.set("role", role);

    fetch(`/api/users?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "Gagal mengambil data pengguna.");
        }
        return result;
      })
      .then((result) => {
        setUsers(Array.isArray(result.data) ? result.data : []);
        setPagination(result.pagination);
        setSummary(result.summary ?? EMPTY_SUMMARY);
        setError("");
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
        setUsers([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, role, search]);

  const pageNumbers = useMemo(() => {
    const totalPages = pagination.totalPages;
    if (totalPages <= 0) return [];
    const visibleCount = Math.min(5, totalPages);
    const start = Math.max(1, Math.min(page - 2, totalPages - visibleCount + 1));
    return Array.from({ length: visibleCount }, (_, index) => start + index);
  }, [page, pagination.totalPages]);

  const rangeStart = pagination.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, pagination.total);

  const tabs: { value: RoleFilter; label: string; count: number }[] = [
    { value: "", label: "Semua Akun", count: summary.all },
    { value: "ADMIN", label: "Admin", count: summary.admin },
    { value: "PENGELOLA", label: "Pengelola", count: summary.pengelola },
  ];

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
    setLoading(true);
  }

  function changeRole(value: RoleFilter) {
    setRole(value);
    setPage(1);
    setLoading(true);
  }

  return (
    <>
      <UserCreatedToast />

      <div className="space-y-4">
        <section className="flex min-h-[110px] flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
          <div>
            <h1 className="text-[23px] font-bold tracking-tight text-slate-900">
              Daftar Akun Pengguna
            </h1>
          </div>
          <Link
            href="/users/new"
            className="inline-flex h-12 items-center gap-3 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            <Plus size={18} />
            Buat Akun
          </Link>
        </section>

        <section className="flex flex-wrap items-center gap-6 rounded-xl border border-[#cbd5e8] bg-white px-4 py-4 shadow-sm">
          <label className="relative block w-full max-w-[175px]">
            <span className="sr-only">Cari akun pengguna</span>
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Cari akun..."
              className="h-[36px] w-full rounded-lg border border-[#cbd5e8] bg-[#f8f8f8] pl-9 pr-3 text-xs outline-none transition focus:border-blue-500 focus:bg-white"
            />
          </label>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#cbd5e8] bg-[#f7f7f7] p-1">
            {tabs.map((tab) => {
              const selected = role === tab.value;
              return (
                <button
                  key={tab.value || "all"}
                  type="button"
                  onClick={() => changeRole(tab.value)}
                  aria-pressed={selected}
                  className={`rounded-md px-3 py-2 text-xs transition ${selected
                      ? "bg-white font-semibold text-slate-900 shadow-sm"
                      : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                    }`}
                >
                  {tab.label}
                  <span className="ml-2 text-[10px]">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-[#dbe5f5] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] table-fixed border-collapse text-left">
              <colgroup>
                <col className="w-[29%]" />
                <col className="w-[36%]" />
                <col className="w-[21%]" />
                <col className="w-[14%]" />
              </colgroup>
              <thead className="bg-[#edf4ff] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="border-r border-[#dbe5f5] px-5 py-5">Nama Lengkap</th>
                  <th className="border-r border-[#dbe5f5] px-5 py-5">Email</th>
                  <th className="border-r border-[#dbe5f5] px-5 py-5 text-center">Peran</th>
                  <th className="px-5 py-5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3ebf8]">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="h-64 text-center text-sm text-slate-500">
                      Memuat data akun pengguna...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={4} className="h-48 px-6 text-center text-sm text-red-600">
                      {error}
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="h-64 px-6 text-center">
                      <Users className="mx-auto mb-3 text-slate-300" size={34} />
                      <p className="text-sm font-semibold text-slate-700">Akun tidak ditemukan</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Ubah kata kunci pencarian atau pilih kategori akun lainnya.
                      </p>
                    </td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <tr key={user.id} className="h-[92px] transition hover:bg-[#fbfdff]">
                      <td className="border-r border-[#e3ebf8] px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#edf4ff] text-sm font-semibold text-blue-600">
                            {initials(user.name)}
                          </div>
                          <span className="text-sm font-semibold text-slate-900">{user.name}</span>
                        </div>
                      </td>
                      <td className="border-r border-[#e3ebf8] px-5 py-4 text-sm text-slate-800">
                        <span className="break-all">{user.email}</span>
                      </td>
                      <td className="border-r border-[#e3ebf8] px-4 py-4 text-center">
                        <div className="flex flex-col items-center gap-1.5">
                          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#c8ddff] px-3 py-1 text-xs font-medium text-blue-700">
                            <span className="h-2.5 w-2.5 rounded-full border border-blue-600" />
                            <span className="truncate">{roleLabel(user.role)}</span>
                          </span>
                          <span className={`text-[10px] font-medium ${user.isActive ? "text-emerald-700" : "text-slate-400"}`}>
                            {user.isActive ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-center">
                        <Link
                          href={`/users/${user.id}`}
                          className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-semibold text-blue-600 transition hover:text-blue-800"
                        >
                          Lihat Detail
                          <ArrowRight size={19} />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3ebf8] px-6 py-4">
            <p className="text-xs text-slate-500">
              Menampilkan <strong className="font-semibold text-slate-700">{rangeStart}</strong> sampai{" "}
              <strong className="font-semibold text-slate-700">{rangeEnd}</strong> dari{" "}
              <strong className="font-semibold text-slate-700">{pagination.total}</strong> akun pengguna
            </p>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => {
                  setPage((current) => Math.max(1, current - 1));
                  setLoading(true);
                }}
                className="h-9 rounded-lg border border-slate-200 px-3 text-xs text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sebelumnya
              </button>
              {pageNumbers.map((number) => (
                <button
                  key={number}
                  type="button"
                  aria-current={page === number ? "page" : undefined}
                  onClick={() => {
                    setPage(number);
                    setLoading(true);
                  }}
                  className={`h-9 min-w-9 rounded-lg border px-3 text-xs transition ${page === number
                      ? "border-blue-600 bg-blue-600 font-semibold text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                >
                  {number}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= pagination.totalPages || loading}
                onClick={() => {
                  setPage((current) => Math.min(pagination.totalPages, current + 1));
                  setLoading(true);
                }}
                className="h-9 rounded-lg border border-slate-200 px-3 text-xs text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Selanjutnya
              </button>
            </div>
          </footer>
        </section>
      </div>
    </>
  );
}
