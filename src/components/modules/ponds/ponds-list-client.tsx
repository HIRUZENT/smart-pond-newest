
"use client";

import {
    useEffect,
    useMemo,
    useState,
    type FormEvent,
} from "react";

import {
    Plus,
    Search,
    ChevronLeft,
    ChevronRight,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    ArrowRight,
    X,
    Waves,
    Cpu,
    RefreshCw,
    Pencil,
    CheckCircle2,
    Circle,
    Power,
    Info,
    Trash2,
} from "lucide-react";
import Link from "next/link";

// ======================================================
// TYPES
// ======================================================

type DeviceType = "SENSOR" | "FEEDER";

type PondDevice = {
    id: string;
    name: string;
    deviceCode: string;
    type: DeviceType;
    isActive: boolean;
    isOnline: boolean;
    lastSeenAt: Date | string | null;
};

type Pond = {
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
    devices: PondDevice[];
};

type SortField = "name" | "devices" | "status";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

// ======================================================
// CONSTANTS
// ======================================================

const PAGE_SIZE = 6;

// ======================================================
// HELPERS
// ======================================================

function getActiveDeviceCount(pond: Pond) {
    return pond.devices.filter(
        (device) => device.isActive
    ).length;
}

function formatLastSeen(
    value: Date | string | null
) {
    if (!value) {
        return "Belum pernah terhubung";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "-";
    }

    return new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
}


function SortIcon({
    field,
    activeField,
    direction,
}: {
    field: SortField;
    activeField: SortField;
    direction: "asc" | "desc";
}) {
    if (activeField !== field) {
        return (
            <ArrowUpDown
                size={17}
                className="text-slate-400"
            />
        );
    }

    return direction === "asc" ? (
        <ArrowUp
            size={17}
            className="text-blue-600"
        />
    ) : (
        <ArrowDown
            size={17}
            className="text-blue-600"
        />
    );
}

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function PondsListClient({
    initialPonds,
}: {
    initialPonds: Pond[];
}) {
    const [ponds, setPonds] = useState<Pond[]>(
        initialPonds
    );

    // Search and filter
    const [search, setSearch] = useState("");

    const [pondFilter, setPondFilter] =
        useState("ALL");

    const [statusFilter, setStatusFilter] =
        useState<StatusFilter>("ALL");

    // Sorting
    const [sortField, setSortField] =
        useState<SortField>("name");

    const [sortDirection, setSortDirection] =
        useState<"asc" | "desc">("asc");

    // Pagination
    const [page, setPage] = useState(1);

    // Modal
    const [showForm, setShowForm] = useState(false);

    const [selectedPond, setSelectedPond] =
        useState<Pond | null>(null);

    const [editingId, setEditingId] =
        useState<string | null>(null);

    // Form
    const [form, setForm] = useState({
        name: "",
        description: "",
    });

    // Request states
    const [saving, setSaving] = useState(false);

    const [refreshing, setRefreshing] =
        useState(false);

    const [updatingStatus, setUpdatingStatus] =
        useState(false);

    const [formError, setFormError] = useState("");

    const [pageError, setPageError] = useState("");

    const [successMessage, setSuccessMessage] =
        useState("");
    const [deletingPondId, setDeletingPondId] =
        useState<string | null>(null);
    // Keep device presence and last-seen timestamps fresh from Firebase RTDB.
    useEffect(() => {
        let active = true;

        const refreshRealtimeStatus = async () => {
            try {
                const response = await fetch("/api/ponds", { cache: "no-store" });
                const json = await response.json();
                if (active && response.ok && json.success && Array.isArray(json.data)) {
                    setPonds(json.data);
                }
            } catch (error) {
                console.warn("PONDS_REALTIME_STATUS_REFRESH_ERROR", error);
            }
        };

        void refreshRealtimeStatus();
        const interval = window.setInterval(() => {
            void refreshRealtimeStatus();
        }, 10_000);

        return () => {
            active = false;
            window.clearInterval(interval);
        };
    }, []);

    // ====================================================
    // FILTER AND SORT
    // ====================================================

    const filteredPonds = useMemo(() => {
        let result = [...ponds];

        const keyword = search
            .trim()
            .toLowerCase();

        if (keyword) {
            result = result.filter((pond) => {
                return (
                    pond.name.toLowerCase().includes(keyword) ||
                    (pond.description ?? "")
                        .toLowerCase()
                        .includes(keyword)
                );
            });
        }

        if (pondFilter !== "ALL") {
            result = result.filter(
                (pond) => pond.id === pondFilter
            );
        }

        if (statusFilter === "ACTIVE") {
            result = result.filter(
                (pond) => pond.isActive
            );
        }

        if (statusFilter === "INACTIVE") {
            result = result.filter(
                (pond) => !pond.isActive
            );
        }

        result.sort((a, b) => {
            let comparison = 0;

            if (sortField === "name") {
                comparison = a.name.localeCompare(
                    b.name,
                    "id"
                );
            }

            if (sortField === "devices") {
                comparison =
                    getActiveDeviceCount(a) -
                    getActiveDeviceCount(b);
            }

            if (sortField === "status") {
                comparison =
                    Number(a.isActive) -
                    Number(b.isActive);
            }

            return sortDirection === "asc"
                ? comparison
                : -comparison;
        });

        return result;
    }, [
        ponds,
        search,
        pondFilter,
        statusFilter,
        sortField,
        sortDirection,
    ]);

    // ====================================================
    // PAGINATION
    // ====================================================

    const totalPages = Math.max(
        1,
        Math.ceil(filteredPonds.length / PAGE_SIZE)
    );

    const currentPage = Math.min(
        page,
        totalPages
    );

    const startIndex =
        (currentPage - 1) * PAGE_SIZE;

    const visiblePonds = filteredPonds.slice(
        startIndex,
        startIndex + PAGE_SIZE
    );

    const startNumber =
        filteredPonds.length === 0
            ? 0
            : startIndex + 1;

    const endNumber = Math.min(
        startIndex + PAGE_SIZE,
        filteredPonds.length
    );

    // ====================================================
    // SORT HANDLER
    // ====================================================

    function handleSort(field: SortField) {
        if (sortField === field) {
            setSortDirection((current) =>
                current === "asc" ? "desc" : "asc"
            );
        } else {
            setSortField(field);
            setSortDirection("asc");
        }
    }


    // ====================================================
    // REFRESH DATA
    // ====================================================

    async function refreshPonds() {
        setRefreshing(true);
        setPageError("");
        setSuccessMessage("");

        try {
            const response = await fetch(
                "/api/ponds",
                {
                    cache: "no-store",
                }
            );

            const json = await response.json();

            if (!response.ok || !json.success) {
                throw new Error(
                    json.message || "Gagal memuat data kolam."
                );
            }

            if (Array.isArray(json.data)) {
                setPonds(json.data);
            }

            setPage(1);
        } catch (error) {
            setPageError(
                error instanceof Error
                    ? error.message
                    : "Gagal memuat data kolam."
            );
        } finally {
            setRefreshing(false);
        }
    }

    // ====================================================
    // OPEN CREATE FORM
    // ====================================================

    function openCreateForm() {
        setEditingId(null);

        setForm({
            name: "",
            description: "",
        });

        setFormError("");
        setPageError("");
        setShowForm(true);
    }

    // ====================================================
    // OPEN EDIT FORM
    // ====================================================

    function openEditForm(pond: Pond) {
        setSelectedPond(null);

        setEditingId(pond.id);

        setForm({
            name: pond.name,
            description: pond.description ?? "",
        });

        setFormError("");
        setShowForm(true);
    }

    // ====================================================
    // CLOSE FORM
    // ====================================================

    function closeForm() {
        setShowForm(false);
        setEditingId(null);

        setForm({
            name: "",
            description: "",
        });

        setFormError("");
    }

    // ====================================================
    // CREATE / UPDATE POND
    // ====================================================

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        setSaving(true);
        setFormError("");
        setPageError("");

        try {
            const endpoint = editingId
                ? `/api/ponds/${editingId}`
                : "/api/ponds";

            const response = await fetch(endpoint, {
                method: editingId ? "PATCH" : "POST",

                headers: {
                    "Content-Type": "application/json",
                },

                body: JSON.stringify({
                    name: form.name.trim(),
                    description: form.description.trim(),
                }),
            });

            const json = await response.json();

            if (!response.ok || !json.success) {
                throw new Error(
                    json.message || "Gagal menyimpan kolam."
                );
            }

            if (!json.data) {
                throw new Error(
                    "Respons penyimpanan tidak valid."
                );
            }

            if (editingId) {
                setPonds((current) =>
                    current.map((pond) =>
                        pond.id === editingId
                            ? {
                                ...pond,
                                ...json.data,
                            }
                            : pond
                    )
                );

                setSuccessMessage(
                    "Data kolam berhasil diperbarui."
                );
            } else {
                const newPond: Pond = {
                    ...json.data,
                    devices: [],
                };

                setPonds((current) => [
                    newPond,
                    ...current,
                ]);

                setSuccessMessage(
                    "Kolam berhasil ditambahkan."
                );

                setSearch("");
                setPondFilter("ALL");
                setStatusFilter("ALL");
                setSortField("name");
                setSortDirection("asc");
            }

            setPage(1);
            closeForm();
        } catch (error) {
            setFormError(
                error instanceof Error
                    ? error.message
                    : "Terjadi kesalahan."
            );
        } finally {
            setSaving(false);
        }
    }

    // ====================================================
    // UPDATE POND STATUS
    // ====================================================

    async function togglePondStatus(pond: Pond) {
        const nextStatus = !pond.isActive;

        const confirmation = window.confirm(
            nextStatus
                ? `Aktifkan kembali ${pond.name}?`
                : `Nonaktifkan ${pond.name}? Histori kolam dan perangkat tetap disimpan.`
        );

        if (!confirmation) {
            return;
        }

        setUpdatingStatus(true);
        setPageError("");

        try {
            const response = await fetch(
                `/api/ponds/${pond.id}`,
                {
                    method: "PATCH",

                    headers: {
                        "Content-Type": "application/json",
                    },

                    body: JSON.stringify({
                        isActive: nextStatus,
                    }),
                }
            );

            const json = await response.json();

            if (!response.ok || !json.success) {
                throw new Error(
                    json.message ||
                    "Gagal memperbarui status kolam."
                );
            }

            const updatedPond: Pond = {
                ...pond,
                ...json.data,
                devices: pond.devices,
            };

            setPonds((current) =>
                current.map((item) =>
                    item.id === pond.id
                        ? updatedPond
                        : item
                )
            );

            setSelectedPond(updatedPond);

            setSuccessMessage(
                nextStatus
                    ? "Kolam berhasil diaktifkan."
                    : "Kolam berhasil dinonaktifkan."
            );
        } catch (error) {
            setPageError(
                error instanceof Error
                    ? error.message
                    : "Terjadi kesalahan."
            );
        } finally {
            setUpdatingStatus(false);
        }
    }

    async function deletePond(pond: Pond) {
        if (deletingPondId) return;

        const confirmation = window.confirm(
            `PERINGATAN: HAPUS PERMANEN KOLAM "${pond.name}"?\n\n` +
            "Seluruh data kolam, perangkat, pembacaan sensor, " +
            "pengingat, aktivitas operasional, dan eksekusi feeder " +
            "yang terkait akan dihapus permanen.\n\n" +
            "Data master barang dan ledger persediaan global " +
            "tidak ikut dihapus.\n\n" +
            "Tindakan ini tidak dapat dibatalkan."
        );

        if (!confirmation) return;

        setDeletingPondId(pond.id);
        setPageError("");
        setSuccessMessage("");

        try {
            const response = await fetch(
                `/api/ponds/${pond.id}`,
                {
                    method: "DELETE",
                    credentials: "same-origin",
                    cache: "no-store",
                }
            );

            const json = await response.json();

            if (!response.ok || !json.success) {
                throw new Error(
                    json.message || "Gagal menghapus kolam."
                );
            }

            // Hapus kolam dari tampilan tanpa reload.
            setPonds((current) =>
                current.filter((item) => item.id !== pond.id)
            );

            // Reset filter apabila kolam yang dihapus
            // sedang dipilih.
            if (pondFilter === pond.id) {
                setPondFilter("ALL");
            }

            // Tutup detail apabila sedang terbuka.
            setSelectedPond((current) =>
                current?.id === pond.id ? null : current
            );

            // Kembali ke halaman pertama.
            setPage(1);

            setSuccessMessage(
                `Kolam ${pond.name} berhasil dihapus permanen.`
            );

        } catch (error) {
            setPageError(
                error instanceof Error
                    ? error.message
                    : "Terjadi kesalahan saat menghapus kolam."
            );
        } finally {
            setDeletingPondId(null);
        }
    }

    // ====================================================
    // RENDER
    // ====================================================

    return (
        <div className="space-y-4">

            {/* ============================================= */}
            {/* PAGE HEADER */}
            {/* ============================================= */}

            <section className="flex min-h-[110px] flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm">

                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                        Daftar Kolam
                    </h1>

                    <p className="mt-1 text-sm text-slate-500">
                        Kelola identitas kolam dan perangkat
                        yang terhubung.
                    </p>
                </div>

                <div className="flex items-center gap-2">

                    <button
                        type="button"
                        onClick={() => void refreshPonds()}
                        disabled={refreshing}
                        className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                        <RefreshCw
                            size={16}
                            className={
                                refreshing ? "animate-spin" : ""
                            }
                        />

                        <span className="hidden sm:inline">
                            Refresh
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={openCreateForm}
                        className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
                    >
                        <Plus size={18} />
                        Tambah Kolam
                    </button>

                </div>
            </section>

            {/* ============================================= */}
            {/* NOTIFICATION */}
            {/* ============================================= */}

            {successMessage && (
                <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">

                    <CheckCircle2 size={17} />

                    <span>{successMessage}</span>

                    <button
                        type="button"
                        onClick={() => setSuccessMessage("")}
                        className="ml-auto"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {pageError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">

                    <Info size={17} />

                    {pageError}

                    <button
                        type="button"
                        onClick={() => setPageError("")}
                        className="ml-auto"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* ============================================= */}
            {/* SEARCH AND FILTER */}
            {/* ============================================= */}

            <section className="rounded-xl border border-[#cbd5e1] bg-white p-4 shadow-sm">

                <div className="flex flex-col gap-3 lg:flex-row">

                    {/* SEARCH */}

                    <div className="relative flex-1">

                        <Search
                            size={17}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />

                        <input
                            type="text"
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPage(1);
                            }}
                            placeholder="Cari nama kolam atau deskripsi..."
                            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />

                    </div>

                    {/* POND FILTER */}

                    <select
                        value={pondFilter}
                        onChange={(event) => {
                            setPondFilter(event.target.value);
                            setPage(1);
                        }}
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 lg:w-[180px]"
                    >
                        <option value="ALL">
                            Semua Kolam
                        </option>

                        {ponds.map((pond) => (
                            <option
                                key={pond.id}
                                value={pond.id}
                            >
                                {pond.name}
                            </option>
                        ))}
                    </select>

                    {/* STATUS FILTER */}

                    <select
                        value={statusFilter}
                        onChange={(event) => {
                            setStatusFilter(
                                event.target.value as StatusFilter
                            );

                            setPage(1);
                        }}
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 lg:w-[170px]"
                    >
                        <option value="ALL">
                            Semua Status
                        </option>

                        <option value="ACTIVE">
                            Aktif
                        </option>

                        <option value="INACTIVE">
                            Tidak Aktif
                        </option>
                    </select>

                </div>
            </section>

            {/* ============================================= */}
            {/* POND TABLE */}
            {/* ============================================= */}

            <section className="overflow-hidden rounded-xl border border-blue-100 bg-white shadow-sm">

                <div className="overflow-x-auto">

                    <table className="w-full min-w-[760px] border-collapse text-sm">

                        {/* TABLE HEADER */}

                        <thead className="bg-[#edf4ff]">

                            <tr className="h-[52px] text-xs font-semibold uppercase tracking-wide text-slate-600">

                                <th className="w-[26%] border-r border-blue-100 px-5 text-left">

                                    <button
                                        type="button"
                                        onClick={() => handleSort("name")}
                                        className="flex items-center gap-2"
                                    >
                                        <SortIcon
                                            field="name"
                                            activeField={sortField}
                                            direction={sortDirection}
                                        />
                                        Kolam
                                    </button>

                                </th>

                                <th className="w-[32%] border-r border-blue-100 px-5 text-center">

                                    <button
                                        type="button"
                                        onClick={() => handleSort("devices")}
                                        className="mx-auto flex items-center gap-2"
                                    >
                                        <SortIcon
                                            field="devices"
                                            activeField={sortField}
                                            direction={sortDirection}
                                        />
                                        Jumlah Perangkat Aktif
                                    </button>

                                </th>

                                <th className="w-[24%] border-r border-blue-100 px-5 text-center">

                                    <button
                                        type="button"
                                        onClick={() => handleSort("status")}
                                        className="mx-auto flex items-center gap-2"
                                    >
                                        <SortIcon
                                            field="status"
                                            activeField={sortField}
                                            direction={sortDirection}
                                        />
                                        Status
                                    </button>

                                </th>

                                <th className="w-[18%] px-5 text-center">
                                    Aksi
                                </th>

                            </tr>

                        </thead>

                        {/* TABLE BODY */}

                        <tbody>

                            {visiblePonds.length === 0 ? (

                                <tr>
                                    <td
                                        colSpan={4}
                                        className="h-64 text-center"
                                    >

                                        <div className="flex flex-col items-center justify-center gap-3">

                                            <div className="rounded-full bg-blue-50 p-4">
                                                <Waves
                                                    size={30}
                                                    className="text-blue-500"
                                                />
                                            </div>

                                            <div>
                                                <p className="font-semibold text-slate-700">
                                                    Belum ada kolam
                                                </p>

                                                <p className="mt-1 text-xs text-slate-500">
                                                    Tidak ada data kolam yang sesuai
                                                    dengan pencarian atau filter.
                                                </p>
                                            </div>

                                            {ponds.length === 0 && (
                                                <button
                                                    type="button"
                                                    onClick={openCreateForm}
                                                    className="mt-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
                                                >
                                                    + Tambahkan kolam pertama
                                                </button>
                                            )}

                                        </div>

                                    </td>
                                </tr>

                            ) : (

                                visiblePonds.map((pond) => {

                                    const activeDevices =
                                        getActiveDeviceCount(pond);

                                    return (
                                        <tr
                                            key={pond.id}
                                            className="h-[93px] border-t border-blue-100 transition hover:bg-blue-50/30"
                                        >

                                            {/* POND NAME */}

                                            <td className="border-r border-slate-200 px-5">

                                                <div className="flex flex-col gap-1">

                                                    <span className="font-semibold text-slate-800">
                                                        {pond.name}
                                                    </span>

                                                    {pond.description && (
                                                        <span className="text-xs text-slate-500">
                                                            ({pond.description})
                                                        </span>
                                                    )}

                                                </div>

                                            </td>

                                            {/* ACTIVE DEVICE COUNT */}

                                            <td className="border-r border-slate-200 px-5 text-center">

                                                <span className="font-semibold text-slate-800">
                                                    {activeDevices}
                                                </span>

                                            </td>

                                            {/* STATUS */}

                                            <td className="border-r border-slate-200 px-5 text-center">

                                                {pond.isActive ? (

                                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-700">

                                                        <Circle
                                                            size={7}
                                                            fill="currentColor"
                                                        />

                                                        Aktif

                                                    </span>

                                                ) : (

                                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">

                                                        <Circle
                                                            size={7}
                                                            fill="currentColor"
                                                        />

                                                        Tidak Aktif

                                                    </span>

                                                )}

                                            </td>

                                            {/* ACTION */}


                                            <td className="px-4 text-center">
                                                <div className="flex items-center justify-center gap-3">

                                                    {/* LIHAT DETAIL */}
                                                    <Link
                                                        href={`/ponds/${pond.id}`}
                                                        className="
                inline-flex items-center gap-2
                whitespace-nowrap
                font-semibold text-blue-600
                transition hover:text-blue-800
            "
                                                    >
                                                        Lihat Detail
                                                        <ArrowRight size={19} />
                                                    </Link>

                                                    {/* HAPUS PERMANEN */}
                                                    <button
                                                        type="button"
                                                        title={`Hapus permanen ${pond.name}`}
                                                        aria-label={`Hapus permanen ${pond.name}`}
                                                        disabled={deletingPondId !== null}
                                                        onClick={() => void deletePond(pond)}
                                                        className="
                inline-flex h-9 w-9 shrink-0
                items-center justify-center
                rounded-lg border border-red-200
                bg-white text-red-500
                transition-all duration-200
                hover:border-red-300
                hover:bg-red-50
                hover:text-red-700
                disabled:cursor-not-allowed
                disabled:opacity-40
            "
                                                    >
                                                        {deletingPondId === pond.id ? (
                                                            <RefreshCw
                                                                size={17}
                                                                className="animate-spin"
                                                            />
                                                        ) : (
                                                            <Trash2 size={17} />
                                                        )}
                                                    </button>

                                                </div>
                                            </td>


                                        </tr>
                                    );
                                })

                            )}

                        </tbody>

                    </table>

                </div>

                {/* =========================================== */}
                {/* PAGINATION */}
                {/* =========================================== */}

                <div className="flex flex-col items-center justify-between gap-3 border-t border-blue-100 px-5 py-4 sm:flex-row">

                    <p className="text-xs text-slate-500">

                        Menampilkan{" "}

                        <span className="font-semibold text-slate-700">
                            {startNumber}
                        </span>

                        {" "}sampai{" "}

                        <span className="font-semibold text-slate-700">
                            {endNumber}
                        </span>

                        {" "}dari{" "}

                        <span className="font-semibold text-slate-700">
                            {filteredPonds.length}
                        </span>

                        {" "}kolam

                    </p>

                    <div className="flex items-center gap-1.5">

                        <button
                            type="button"
                            disabled={currentPage === 1}
                            onClick={() =>
                                setPage((current) =>
                                    Math.max(1, current - 1)
                                )
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronLeft size={14} />
                            Sebelumnya
                        </button>

                        {Array.from(
                            { length: totalPages },
                            (_, index) => index + 1
                        ).map((pageNumber) => (

                            <button
                                key={pageNumber}
                                type="button"
                                onClick={() => setPage(pageNumber)}
                                className={`h-8 min-w-8 rounded-lg border px-2 text-xs font-semibold transition ${currentPage === pageNumber
                                    ? "border-blue-600 bg-blue-600 text-white"
                                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                                    }`}
                            >
                                {pageNumber}
                            </button>

                        ))}

                        <button
                            type="button"
                            disabled={currentPage >= totalPages}
                            onClick={() =>
                                setPage((current) =>
                                    Math.min(totalPages, current + 1)
                                )
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            Selanjutnya
                            <ChevronRight size={14} />
                        </button>

                    </div>

                </div>

            </section>

            {/* ============================================= */}
            {/* INFORMATION */}
            {/* ============================================= */}

            <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-3 text-xs leading-relaxed text-slate-600">

                <Info
                    size={16}
                    className="mt-0.5 shrink-0 text-blue-600"
                />

                <p>
                    Status aktif menunjukkan status administrasi
                    kolam atau perangkat dalam sistem, bukan
                    indikator bahwa perangkat sedang online.
                    Histori tetap disimpan ketika kolam dinonaktifkan.
                </p>

            </div>

            {/* ============================================= */}
            {/* CREATE / EDIT MODAL */}
            {/* ============================================= */}

            {showForm && (

                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">

                    <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">

                        {/* MODAL HEADER */}

                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">

                            <div>

                                <h2 className="text-lg font-bold text-slate-900">
                                    {editingId
                                        ? "Edit Kolam"
                                        : "Tambah Kolam"}
                                </h2>

                                <p className="mt-1 text-xs text-slate-500">
                                    Masukkan informasi identitas kolam.
                                </p>

                            </div>

                            <button
                                type="button"
                                onClick={closeForm}
                                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                            >
                                <X size={19} />
                            </button>

                        </div>

                        {/* FORM */}

                        <form
                            onSubmit={handleSubmit}
                            className="space-y-5 p-6"
                        >

                            {formError && (
                                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                                    {formError}
                                </div>
                            )}

                            {/* NAME */}

                            <div className="space-y-1.5">

                                <label
                                    htmlFor="pond-name"
                                    className="text-sm font-semibold text-slate-700"
                                >
                                    Nama Kolam
                                    <span className="ml-1 text-red-500">
                                        *
                                    </span>
                                </label>

                                <input
                                    id="pond-name"
                                    type="text"
                                    required
                                    maxLength={100}
                                    value={form.name}
                                    onChange={(event) =>
                                        setForm((current) => ({
                                            ...current,
                                            name: event.target.value,
                                        }))
                                    }
                                    placeholder="Contoh: Kolam 1"
                                    className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                />

                            </div>

                            {/* DESCRIPTION */}

                            <div className="space-y-1.5">

                                <label
                                    htmlFor="pond-description"
                                    className="text-sm font-semibold text-slate-700"
                                >
                                    Deskripsi
                                </label>

                                <textarea
                                    id="pond-description"
                                    rows={3}
                                    maxLength={1000}
                                    value={form.description}
                                    onChange={(event) =>
                                        setForm((current) => ({
                                            ...current,
                                            description: event.target.value,
                                        }))
                                    }
                                    placeholder="Contoh: Kolam budidaya ikan lele"
                                    className="w-full resize-none rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                />

                            </div>

                            {/* ACTION */}

                            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">

                                <button
                                    type="button"
                                    onClick={closeForm}
                                    disabled={saving}
                                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                                >
                                    Batal
                                </button>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                                >

                                    {saving && (
                                        <RefreshCw
                                            size={15}
                                            className="animate-spin"
                                        />
                                    )}

                                    {saving
                                        ? "Menyimpan..."
                                        : editingId
                                            ? "Simpan Perubahan"
                                            : "Simpan Kolam"}

                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}

            {/* ============================================= */}
            {/* POND DETAIL MODAL */}
            {/* ============================================= */}

            {selectedPond && (

                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">

                    <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">

                        {/* HEADER */}

                        <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-5">

                            <div>

                                <h2 className="text-lg font-bold text-slate-900">
                                    {selectedPond.name}
                                </h2>

                                <p className="mt-1 text-xs text-slate-500">
                                    Detail informasi kolam dan perangkat.
                                </p>

                            </div>

                            <button
                                type="button"
                                onClick={() => setSelectedPond(null)}
                                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                            >
                                <X size={19} />
                            </button>

                        </div>

                        <div className="space-y-6 p-6">

                            {/* POND INFORMATION */}

                            <section className="space-y-3">

                                <h3 className="font-semibold text-slate-800">
                                    Informasi Kolam
                                </h3>

                                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">

                                    <div>
                                        <p className="text-xs text-slate-500">
                                            Nama Kolam
                                        </p>

                                        <p className="mt-1 font-semibold text-slate-800">
                                            {selectedPond.name}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="text-xs text-slate-500">
                                            Status Kolam
                                        </p>

                                        <p className={`mt-1 font-semibold ${selectedPond.isActive
                                            ? "text-green-600"
                                            : "text-slate-500"
                                            }`}>
                                            {selectedPond.isActive
                                                ? "Aktif"
                                                : "Tidak Aktif"}
                                        </p>
                                    </div>

                                    <div className="sm:col-span-2">

                                        <p className="text-xs text-slate-500">
                                            Deskripsi
                                        </p>

                                        <p className="mt-1 text-sm text-slate-700">
                                            {selectedPond.description ||
                                                "Tidak ada deskripsi."}
                                        </p>

                                    </div>

                                </div>

                            </section>

                            {/* DEVICE INFORMATION */}

                            <section className="space-y-3">

                                <div className="flex items-center justify-between">

                                    <h3 className="font-semibold text-slate-800">
                                        Perangkat Terhubung
                                    </h3>

                                    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                                        {selectedPond.devices.length} Perangkat
                                    </span>

                                </div>

                                {selectedPond.devices.length === 0 ? (

                                    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">

                                        <Cpu
                                            size={28}
                                            className="mx-auto text-slate-400"
                                        />

                                        <p className="mt-2 text-sm font-medium text-slate-600">
                                            Belum ada perangkat terhubung.
                                        </p>

                                    </div>

                                ) : (

                                    <div className="space-y-2">

                                        {selectedPond.devices.map((device) => (

                                            <div
                                                key={device.id}
                                                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                                            >

                                                <div className="flex items-start gap-3">

                                                    <div className="rounded-lg bg-blue-50 p-2">
                                                        <Cpu
                                                            size={19}
                                                            className="text-blue-600"
                                                        />
                                                    </div>

                                                    <div>

                                                        <p className="font-semibold text-slate-800">
                                                            {device.name}
                                                        </p>

                                                        <p className="mt-1 text-xs text-slate-500">
                                                            {device.deviceCode}
                                                        </p>

                                                        <p className="mt-1 text-xs text-slate-500">
                                                            {device.type === "SENSOR"
                                                                ? "Sensor"
                                                                : "Auto Feeder"}
                                                        </p>

                                                        <p className="mt-1 text-xs text-slate-400">
                                                            Terakhir terhubung:{" "}
                                                            {formatLastSeen(
                                                                device.lastSeenAt
                                                            )}
                                                        </p>

                                                    </div>

                                                </div>

                                                <div className="flex flex-wrap gap-1.5">
                                                    <span className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${device.isActive
                                                        ? "bg-green-50 text-green-700"
                                                        : "bg-slate-100 text-slate-500"
                                                        }`}>
                                                        {device.isActive ? "Aktif" : "Tidak Aktif"}
                                                    </span>
                                                    <span className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${device.isOnline
                                                        ? "bg-emerald-50 text-emerald-700"
                                                        : "bg-amber-50 text-amber-700"
                                                        }`}>
                                                        {device.isOnline ? "Online" : "Offline"}
                                                    </span>
                                                </div>

                                            </div>

                                        ))}

                                    </div>

                                )}

                            </section>

                            {/* ACTIVE DEVICE SUMMARY */}

                            <div className="flex items-center justify-between rounded-xl bg-blue-50 px-4 py-3">

                                <span className="text-sm text-slate-600">
                                    Jumlah perangkat aktif
                                </span>

                                <span className="text-lg font-bold text-blue-700">
                                    {getActiveDeviceCount(selectedPond)}
                                </span>

                            </div>

                            {/* FOOTER ACTION */}

                            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">

                                <button
                                    type="button"
                                    onClick={() =>
                                        void togglePondStatus(selectedPond)
                                    }
                                    disabled={updatingStatus}
                                    className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${selectedPond.isActive
                                        ? "border-red-200 text-red-600 hover:bg-red-50"
                                        : "border-green-200 text-green-700 hover:bg-green-50"
                                        }`}
                                >

                                    <Power size={16} />

                                    {updatingStatus
                                        ? "Memproses..."
                                        : selectedPond.isActive
                                            ? "Nonaktifkan Kolam"
                                            : "Aktifkan Kolam"}

                                </button>

                                <div className="flex gap-2">

                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSelectedPond(null)
                                        }
                                        className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50"
                                    >
                                        Tutup
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            openEditForm(selectedPond)
                                        }
                                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                                    >

                                        <Pencil size={15} />

                                        Edit Kolam

                                    </button>

                                </div>

                            </div>

                        </div>

                    </div>

                </div>

            )}

        </div>
    );
}
