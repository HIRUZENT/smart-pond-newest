
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import {
  Search,
  Plus,
  Users,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";

type UserRecord = {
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

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

function formatDate(value: string | null) {
  if (!value) return "Belum pernah login";

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function UsersClient() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");

  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadUsers() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "10",
        });

        if (search.trim()) {
          params.set("search", search.trim());
        }

        if (role) {
          params.set("role", role);
        }

        if (active) {
          params.set("active", active);
        }

        const response = await fetch(
          `/api/users?${params.toString()}`,
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Gagal mengambil data");
        }

        if (!cancelled) {
          setUsers(result.data);
          setPagination(result.pagination);
        }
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

    loadUsers();

    return () => {
      cancelled = true;
    };
  }, [search, role, active, page]);

  return (
    <div className="space-y-6">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Daftar Akun Pengguna
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Kelola akun dan hak akses pengguna SMART-POND.
          </p>
        </div>

        <Link
          href="/users/new"
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} />
          Buat Akun
        </Link>

      </div>

      {/* FILTER */}

      <div className="rounded-xl border border-slate-200 bg-white p-4">

        <div className="grid gap-3 md:grid-cols-[1fr_200px_200px]">

          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama atau email..."
              className="w-full rounded-lg border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
          >
            <option value="">Semua Role</option>
            <option value="ADMIN">Admin</option>
            <option value="PENGELOLA">Pengelola</option>
          </select>

          <select
            value={active}
            onChange={(e) => {
              setActive(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
          >
            <option value="">Semua Status</option>
            <option value="true">Aktif</option>
            <option value="false">Nonaktif</option>
          </select>

        </div>
      </div>

      {/* TABLE */}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">

        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="font-bold text-slate-900">
              Pengguna Terdaftar
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Total {pagination.total} akun
            </p>
          </div>

          <Users className="text-slate-400" size={22} />
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Memuat data pengguna...
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-red-600">
            {error}
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="mx-auto mb-3 text-slate-300" size={35} />

            <p className="font-semibold text-slate-700">
              Belum ada akun pengguna
            </p>

            <p className="mt-2 text-sm text-slate-500">
              Coba ubah filter atau buat akun baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left">

              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4">Nama Lengkap</th>
                  <th className="px-5 py-4">Email</th>
                  <th className="px-5 py-4">Role</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Login Terakhir</th>
                  <th className="px-5 py-4">Aksi</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">

                {users.map((user) => (
                  <tr key={user.id} className="hover:bg-slate-50">

                    <td className="px-5 py-4">
                      <div className="font-semibold text-slate-800">
                        {user.name}
                      </div>
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {user.email}
                    </td>

                    <td className="px-5 py-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        user.role === "ADMIN"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-purple-50 text-purple-700"
                      }`}>
                        {user.role === "ADMIN" ? "Admin" : "Pengelola"}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        user.isActive
                          ? "bg-green-50 text-green-700"
                          : "bg-red-50 text-red-700"
                      }`}>
                        {user.isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-xs text-slate-500">
                      {formatDate(user.lastLoginAt)}
                    </td>

                    <td className="px-5 py-4">
                      <Link
                        href={`/users/${user.id}`}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800"
                      >
                        <Eye size={16} />
                        Lihat Detail
                      </Link>
                    </td>

                  </tr>
                ))}

              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION */}

        {!loading && pagination.totalPages > 0 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4">

            <p className="text-xs text-slate-500">
              Halaman {pagination.page} dari {pagination.totalPages}
            </p>

            <div className="flex gap-2">

              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-30"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft size={18} />
              </button>

              <button
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-30"
                aria-label="Halaman berikutnya"
              >
                <ChevronRight size={18} />
              </button>

            </div>
          </div>
        )}

      </div>
    </div>
  );
}
