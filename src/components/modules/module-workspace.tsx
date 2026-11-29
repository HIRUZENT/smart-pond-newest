
"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  Plus,
  RefreshCw,
  Search,
  Save,
  AlertCircle,
  Pencil,
  X,
} from "lucide-react";

type WorkspaceRow = Record<string, unknown> & {
  id: string | number;
};

type WorkspaceResponse = {
  success?: boolean;
  message?: string;
  data?: unknown;
};

function isWorkspaceRow(value: unknown): value is WorkspaceRow {
  if (typeof value !== "object" || value === null || !("id" in value)) {
    return false;
  }

  const id = (value as { id: unknown }).id;

  return typeof id === "string" || typeof id === "number";
}

function getNestedValue(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, key) => {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }

    return (current as Record<string, unknown>)[key];
  }, source);
}

async function fetchWorkspaceRows(
  endpoint: string,
  signal?: AbortSignal
): Promise<WorkspaceRow[]> {
  const response = await fetch(endpoint, {
    cache: "no-store",
    signal,
  });

  const json = (await response.json()) as WorkspaceResponse;

  if (!response.ok || !json.success) {
    throw new Error(json.message || "Gagal memuat data");
  }

  return Array.isArray(json.data)
    ? json.data.filter(isWorkspaceRow)
    : [];
}

export type Field = {
  name: string;
  label: string;
  type?: "text" | "number" | "datetime-local" | "select" | "textarea";
  required?: boolean;
  options?: { label: string; value: string }[];
  placeholder?: string;
};

type ModuleWorkspaceProps = {
  title: string;
  description: string;
  endpoint: string;
  fields: Field[];
  columns: { key: string; label: string }[];
  createLabel?: string;
  canCreate?: boolean;

  // URL halaman baru untuk membuat data
  createHref?: string;
};

export default function ModuleWorkspace({
  title,
  description,
  endpoint,
  fields,
  columns,
  createLabel = "Tambah Data",
  canCreate = true,
  createHref,
}: ModuleWorkspaceProps) {
  const [rows, setRows] = useState<WorkspaceRow[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError("");

    try {
      setRows(await fetchWorkspaceRows(endpoint));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Terjadi kesalahan"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    void fetchWorkspaceRows(endpoint, controller.signal)
      .then((data) => setRows(data))
      .catch((e: unknown) => {
        if (e instanceof Error && e.name === "AbortError") {
          return;
        }

        setError(
          e instanceof Error ? e.message : "Terjadi kesalahan"
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [endpoint]);

  function startEdit(row: WorkspaceRow) {
    const next: Record<string, string> = {};

    for (const field of fields) {
      const raw = row[field.name];

      if (raw === null || raw === undefined) {
        next[field.name] = "";
      } else if (raw instanceof Date) {
        next[field.name] = raw.toISOString().slice(0, 16);
      } else {
        next[field.name] = String(raw);
      }
    }

    setValues(next);
    setEditingId(String(row.id));
    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setValues({});
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");

    try {
      const payload: Record<string, unknown> = {};

      for (const field of fields) {
        const raw = values[field.name] ?? "";

        payload[field.name] =
          field.type === "number" && raw !== ""
            ? Number(raw)
            : raw;
      }

      const response = await fetch(
        editingId ? `${endpoint}/${editingId}` : endpoint,
        {
          method: editingId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Gagal menyimpan data"
        );
      }

      closeForm();
      await load();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Gagal menyimpan data"
      );
    } finally {
      setSaving(false);
    }
  }

  const filtered = rows.filter((row) =>
    `${String(row.name ?? "")} ${String(row.title ?? "")} ${String(
      row.deviceCode ?? ""
    )} ${String(getNestedValue(row, "pond.name") ?? "")}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">

      {/* HEADER MODUL */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {title}
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            {description}
          </p>
        </div>

        <div className="flex gap-2">

          {/* REFRESH */}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm transition hover:bg-slate-50"
          >
            <RefreshCw size={15} />
            Refresh
          </button>

          {/* TAMBAH DATA */}
          {canCreate && (
            createHref ? (
              <Link
                href={createHref}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                <Plus size={16} />
                {createLabel}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  closeForm();
                  setShowForm(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                <Plus size={16} />
                {createLabel}
              </button>
            )
          )}
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* FORM INLINE UNTUK MODUL LAIN DAN EDIT DATA */}
      {showForm && (
        <form
          onSubmit={submit}
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2"
        >
          <div className="flex items-center justify-between md:col-span-2">
            <h2 className="font-semibold">
              {editingId ? "Edit Data" : createLabel}
            </h2>

            <button
              type="button"
              onClick={closeForm}
              className="rounded p-1 text-slate-400 hover:bg-slate-100"
            >
              <X size={17} />
            </button>
          </div>

          {fields.map((field) => (
            <label
              key={field.name}
              className={`block space-y-1.5 ${
                field.type === "textarea"
                  ? "md:col-span-2"
                  : ""
              }`}
            >
              <span className="text-sm font-medium text-slate-700">
                {field.label}
                {field.required ? " *" : ""}
              </span>

              {field.type === "select" ? (
                <select
                  required={field.required}
                  value={values[field.name] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [field.name]: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">
                    Pilih {field.label}
                  </option>

                  {field.options?.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : field.type === "textarea" ? (
                <textarea
                  required={field.required}
                  value={values[field.name] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [field.name]: e.target.value,
                    }))
                  }
                  placeholder={field.placeholder}
                  rows={3}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
              ) : (
                <input
                  required={field.required}
                  type={field.type ?? "text"}
                  value={values[field.name] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [field.name]: e.target.value,
                    }))
                  }
                  placeholder={field.placeholder}
                  step={
                    field.type === "number"
                      ? "any"
                      : undefined
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
              )}
            </label>
          ))}

          <div className="flex justify-end gap-2 md:col-span-2">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg border px-4 py-2 text-sm"
            >
              Batal
            </button>

            <button
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Save size={15} />
              {saving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      )}

      {/* TABEL DATA */}
      <div className="rounded-xl border border-slate-200 bg-white">

        {/* SEARCH */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="font-semibold text-slate-800">
            Daftar {title}
          </div>

          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari data..."
              className="rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        {/* TABLE */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className="whitespace-nowrap px-4 py-3 font-semibold"
                  >
                    {column.label}
                  </th>
                ))}

                <th className="px-4 py-3">
                  Aksi
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="p-8 text-center text-slate-500"
                  >
                    Memuat data...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="p-8 text-center text-slate-500"
                  >
                    Belum ada data.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50"
                  >
                    {columns.map((column) => {
                      const value = getNestedValue(
                        row,
                        column.key
                      );

                      const display =
                        typeof value === "boolean"
                          ? value
                            ? "Aktif"
                            : "Nonaktif"
                          : value === null ||
                              value === undefined ||
                              value === ""
                            ? "—"
                            : typeof value === "object"
                              ? JSON.stringify(value)
                              : String(value);

                      return (
                        <td
                          key={column.key}
                          className="whitespace-nowrap px-4 py-3 text-slate-700"
                        >
                          {display}
                        </td>
                      );
                    })}

                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => startEdit(row)}
                        className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs text-blue-700 transition hover:bg-blue-50"
                      >
                        <Pencil size={13} />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER */}
        <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          {filtered.length} data ditampilkan
        </div>
      </div>
    </div>
  );
}
