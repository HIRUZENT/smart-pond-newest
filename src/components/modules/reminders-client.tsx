
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";

import {
  Plus,
  Search,
  Eye,
  Trash2,
  X,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CalendarClock,
  AlertCircle,
  Save,
} from "lucide-react";

// ======================================================
// TYPES
// ======================================================

type TriggerType =
  | "WATER_QUALITY"
  | "DEVICE_METRIC"
  | "MAINTENANCE_SCHEDULE"
  | "INVENTORY_LOW";

type ActionMode =
  | "MANUAL"
  | "AUTOMATIC"
  | "BOTH";

type Parameter = "PH" | "TEMPERATURE" | "TDS";

type PondOption = {
  id: string;
  name: string;
  description: string | null;
};

type UserOption = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type InventoryOption = {
  id: string;
  name: string;
  unit: string;
  minimumStock: string;
};

type FeederOption = {
  id: string;
  name: string;
  deviceCode: string;
  pond: {
    id: string;
    name: string;
  } | null;
};

type ReminderCondition = {
  source: string;
  parameter: string | null;
  deviceId: string | null;
  metricKey: string;
  operator: string;
  value: string | number;
  upperValue: string | number | null;
  unit: string | null;
};

type ReminderRule = {
  id: string;
  name: string;
  triggerType: TriggerType;

  pondId: string | null;

  pond: {
    id: string;
    name: string;
    description: string | null;
  } | null;

  parameter: Parameter | null;

  minimumValue: string | number | null;
  maximumValue: string | number | null;

  maintenanceTask: string | null;
  scheduledAt: string | null;
  scheduleTimezone: string | null;
  repeatIntervalMinutes: number | null;
  nextRunAt: string | null;

  triggerItem: {
    id: string;
    name: string;
    unit: string;
    currentStock: string | number;
    minimumStock: string | number;
  } | null;

  assignedToId: string | null;

  assignedTo: {
    id: string;
    name: string;
    email: string;
  } | null;

  actionMode: ActionMode;
  instruction: string | null;
  logicBetweenGroups: "AND" | "OR";

  feederDevice: {
    id: string;
    name: string;
    deviceCode: string;
    isActive: boolean;
  } | null;

  feedItem: {
    id: string;
    name: string;
    unit: string;
    currentStock: string | number;
  } | null;

  throwCount: number | null;

  isActive: boolean;

  conditionGroups: {
    id: string;
    label: string | null;
    groupOrder: number;
    logicOperator: "AND" | "OR";
    conditions: ReminderCondition[];
  }[];

  inventoryActions: {
    id: string;
    direction: "IN" | "OUT";
    quantity: string | number;
    unitSnapshot: string;
    item: {
      id: string;
      name: string;
      unit: string;
    };
  }[];

  _count: {
    events: number;
  };
};

type Props = {
  ponds: PondOption[];
  users: UserOption[];
  inventoryItems: InventoryOption[];
  feederDevices: FeederOption[];
};

type FormState = {
  name: string;
  triggerType: TriggerType;
  pondId: string;

  parameter: Parameter;
  thresholdDirection: "ABOVE" | "BELOW";
  threshold: string;

  maintenanceTask: string;
  scheduledAt: string;
  repeatIntervalMinutes: string;

  triggerItemId: string;

  assignedToId: string;

  actionMode: ActionMode;
  instruction: string;

  feederDeviceId: string;
  feedItemId: string;
  throwCount: string;
};

const INITIAL_FORM: FormState = {
  name: "",
  triggerType: "WATER_QUALITY",
  pondId: "",

  parameter: "PH",
  thresholdDirection: "ABOVE",
  threshold: "",

  maintenanceTask: "",
  scheduledAt: "",
  repeatIntervalMinutes: "",

  triggerItemId: "",

  assignedToId: "",

  actionMode: "MANUAL",
  instruction: "",

  feederDeviceId: "",
  feedItemId: "",
  throwCount: "1",
};

const PAGE_SIZE = 6;

// ======================================================
// FORMAT HELPERS
// ======================================================

function formatNumber(value: string | number) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "—";
  }

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(number);
}

function formatDate(value: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatTime(value: string) {
  const date = new Date(value);

  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

// Input datetime-local dianggap sebagai waktu WIB.
// Offset +07:00 dikirim agar tidak bergantung pada
// timezone server Node.js.

function toJakartaISO(value: string) {
  if (!value) return "";

  return new Date(
    `${value}:00+07:00`
  ).toISOString();
}

function getParameterLabel(parameter: string | null) {
  switch (parameter) {
    case "PH":
      return "pH";

    case "TEMPERATURE":
      return "Suhu";

    case "TDS":
      return "TDS";

    default:
      return parameter ?? "Parameter";
  }
}

// ======================================================
// TRIGGER SUMMARY
// ======================================================

function getScheduleSummary(rule: ReminderRule) {
  if (!rule.scheduledAt) {
    return "Jadwal belum diatur";
  }

  const time = formatTime(rule.scheduledAt);
  const interval = rule.repeatIntervalMinutes;

  if (!interval || interval <= 0) {
    return `Satu kali · ${formatDate(rule.scheduledAt)}`;
  }

  if (interval === 10080) {
    const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "long", timeZone: "Asia/Jakarta" }).format(new Date(rule.scheduledAt));
    return `Setiap ${weekday} pukul ${time} WIB`;
  }

  if (interval % 1440 === 0) {
    const days = interval / 1440;
    if (days === 1) return `Setiap hari pukul ${time} WIB`;
    return `Setiap ${days} hari sekali pukul ${time} WIB`;
  }

  if (interval % 60 === 0) {
    return `Setiap ${interval / 60} jam sekali`;
  }

  return `Setiap ${interval} menit sekali`;
}

function getTriggerSummary(rule: ReminderRule) {
  if (rule.triggerType === "WATER_QUALITY") {
    const parameter = getParameterLabel(rule.parameter);

    const conditions: string[] = [];

    if (rule.minimumValue !== null) {
      conditions.push(
        `${parameter} < ${formatNumber(rule.minimumValue)}`
      );
    }

    if (rule.maximumValue !== null) {
      conditions.push(
        `${parameter} > ${formatNumber(rule.maximumValue)}`
      );
    }

    return conditions.join(" atau ") || "Ambang batas belum diatur";
  }

  if (rule.triggerType === "MAINTENANCE_SCHEDULE") {
    return getScheduleSummary(rule);
  }

  if (rule.triggerType === "INVENTORY_LOW") {
    if (!rule.triggerItem) {
      return "Stok minimum";
    }

    return (
      `Stok ${rule.triggerItem.name} ≤ ` +
      `${formatNumber(rule.triggerItem.minimumStock)} ` +
      rule.triggerItem.unit
    );
  }

  const operators: Record<string, string> = {
    LT: "<", LTE: "≤", GT: ">", GTE: "≥", EQ: "=", NEQ: "≠", BETWEEN: "antara", OUTSIDE_RANGE: "di luar rentang",
  };
  const weekdays = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  const formatTime = (value: string | number) => {
    const minutes = Number(value);
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  };
  const formatConditionValue = (condition: ReminderCondition, value: string | number) => {
    if (condition.metricKey === "TIME_OF_DAY" || condition.metricKey.startsWith("SCHEDULE_")) return formatTime(value);
    if (condition.metricKey === "DAY_OF_WEEK") return weekdays[Number(value)] ?? String(value);
    return formatNumber(value);
  };
  const groupSummaries = rule.conditionGroups.map((group) => {
    const conditionSummaries = group.conditions.map((condition) => {
      if (condition.metricKey === "SCHEDULE_INTERVAL_DAYS") {
        return `Setiap ${formatNumber(condition.upperValue ?? 0)} hari sekali pukul ${formatTime(condition.value)} WIB`;
      }
      if (condition.metricKey === "SCHEDULE_WEEKLY") {
        return `Setiap ${weekdays[Number(condition.upperValue)] ?? "hari terpilih"} pukul ${formatTime(condition.value)} WIB`;
      }
      if (condition.metricKey === "SCHEDULE_DAILY") {
        return `Setiap hari pukul ${formatTime(condition.value)} WIB`;
      }
      if (condition.metricKey === "SCHEDULE_MONTHLY") {
        return `Setiap tanggal ${formatNumber(condition.upperValue ?? 0)} pukul ${formatTime(condition.value)} WIB`;
      }

      const metric = condition.parameter
        ? getParameterLabel(condition.parameter)
        : condition.metricKey === "TIME_OF_DAY" ? "Jam" : condition.metricKey === "DAY_OF_WEEK" ? "Hari" : condition.metricKey === "HOPPER_REMAINING_KG" ? "Sisa Pakan Feeder" : condition.metricKey;
      const operator = operators[condition.operator] ?? condition.operator;
      return `${metric} ${operator} ${formatConditionValue(condition, condition.value)}` +
        (condition.upperValue !== null ? ` – ${formatConditionValue(condition, condition.upperValue)}` : "");
    });
    return conditionSummaries.join(group.logicOperator === "AND" ? " DAN " : " ATAU ");
  });
  return groupSummaries.join(rule.logicBetweenGroups === "AND" ? " · DAN · " : " · ATAU · ");
}

// ======================================================
// ACTIVITY SUMMARY
// ======================================================

function getActivitySummary(rule: ReminderRule) {
  if (rule.maintenanceTask) {
    return rule.maintenanceTask;
  }

  if (rule.feedItem) {
    return `Beri Pakan ${rule.feedItem.name}`;
  }

  if (rule.triggerType === "INVENTORY_LOW") {
    return "Periksa Persediaan";
  }

  return rule.instruction || "Belum ditentukan";
}

function getTriggerStyle(rule: ReminderRule) {
  if (rule.triggerType === "MAINTENANCE_SCHEDULE") {
    return "border-transparent bg-transparent text-slate-600";
  }

  if (rule.triggerType === "WATER_QUALITY") {
    if (rule.parameter === "PH") {
      return "border-amber-300 bg-amber-50 text-amber-900";
    }

    return "border-red-300 bg-red-50 text-red-900";
  }

  return "border-orange-300 bg-orange-50 text-orange-900";
}

type SortKey = "name" | "pond" | "trigger" | "activity" | "status";

type SortHeaderProps = {
  label: string;
  sortKey: SortKey;
  activeSortKey: SortKey;
  onSort: (key: SortKey) => void;
  className?: string;
};

function SortHeader({
  label,
  sortKey,
  activeSortKey,
  onSort,
  className = "",
}: SortHeaderProps) {
  return (
    <th className={`px-3 py-4 ${className}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="inline-flex items-center gap-2 whitespace-nowrap text-left text-[11px] font-semibold uppercase tracking-wide text-slate-600 hover:text-blue-600"
      >
        <ArrowUpDown
          size={17}
          className={activeSortKey === sortKey ? "text-blue-600" : "text-slate-500"}
        />
        {label}
      </button>
    </th>
  );
}

// ======================================================
// COMPONENT
// ======================================================

export default function RemindersClient({
  ponds,
  users,
  inventoryItems,
  feederDevices,
}: Props) {

  const [rows, setRows] = useState<ReminderRule[]>([]);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [pendingId, setPendingId] = useState<string | null>(null);

  const [error, setError] = useState("");

  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");

  const [pondFilter, setPondFilter] = useState("ALL");

  const [statusFilter, setStatusFilter] = useState("ALL");

  const [assigneeFilter, setAssigneeFilter] = useState("ALL");

  const [page, setPage] = useState(1);

  const [sort, setSort] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  }>({
    key: "name",
    direction: "asc",
  });

  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState<FormState>(INITIAL_FORM);

  const [formError, setFormError] = useState("");

  const [selectedRule, setSelectedRule] =
    useState<ReminderRule | null>(null);

  // ====================================================
  // LOAD RULES
  // ====================================================

  // Fungsi pengambilan data tidak mengubah state React.
  const fetchRules = useCallback(async (): Promise<ReminderRule[]> => {
    const response = await fetch("/api/reminders", {
      method: "GET",
      cache: "no-store",
    });

    const json = (await response.json()) as {
      success: boolean;
      message?: string;
      data?: ReminderRule[];
    };

    if (!response.ok || !json.success) {
      throw new Error(
        json.message || "Gagal mengambil data pengingat."
      );
    }

    return json.data ?? [];
  }, []);

  // Dipakai kembali setelah tambah, ubah, atau hapus aturan.
  const load = useCallback(async () => {
    try {
      const data = await fetchRules();
      setError("");
      setRows(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengambil data pengingat."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchRules]);

  // Ambil data awal secara asynchronous dan abaikan hasil jika komponen
  // sudah dilepas sebelum request selesai.
  useEffect(() => {
    let active = true;

    const refresh = async (initial = false) => {
      try {
        const data = await fetchRules();
        if (!active) return;
        setRows(data);
        if (initial) setError("");
      } catch (err) {
        if (!active) return;
        if (initial) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal mengambil data pengingat."
          );
        } else {
          console.warn("REMINDERS_REALTIME_STATUS_REFRESH_ERROR", err);
        }
      } finally {
        if (active && initial) setLoading(false);
      }
    };

    void refresh(true);
    const interval = window.setInterval(() => {
      void refresh(false);
    }, 10_000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [fetchRules]);

  // ====================================================
  // FILTER + SEARCH + SORT
  // ====================================================

  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    const result = rows.filter((rule) => {

      const searchable = [
        rule.id,
        rule.name,
        rule.maintenanceTask,
        rule.instruction,
        rule.pond?.name,
        rule.assignedTo?.name,
        rule.triggerItem?.name,
        ...rule.conditionGroups.flatMap((group) => group.conditions.map((condition) => condition.metricKey)),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !keyword || searchable.includes(keyword);

      const matchesPond =
        pondFilter === "ALL" ||
        rule.pondId === pondFilter;

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && rule.isActive) ||
        (statusFilter === "INACTIVE" && !rule.isActive);

      const matchesAssignee =
        assigneeFilter === "ALL" ||
        (assigneeFilter === "UNASSIGNED" &&
          !rule.assignedToId) ||
        rule.assignedToId === assigneeFilter;

      return (
        matchesSearch &&
        matchesPond &&
        matchesStatus &&
        matchesAssignee
      );
    });

    result.sort((a, b) => {
      let first = "";
      let second = "";

      switch (sort.key) {
        case "name":
          first = a.name;
          second = b.name;
          break;

        case "pond":
          first = a.pond?.name ?? "";
          second = b.pond?.name ?? "";
          break;

        case "trigger":
          first = getTriggerSummary(a);
          second = getTriggerSummary(b);
          break;

        case "activity":
          first = getActivitySummary(a);
          second = getActivitySummary(b);
          break;

        case "status":
          first = a.isActive ? "1" : "0";
          second = b.isActive ? "1" : "0";
          break;
      }

      const comparison = first.localeCompare(
        second,
        "id",
        { numeric: true }
      );

      return sort.direction === "asc"
        ? comparison
        : -comparison;
    });

    return result;
  }, [
    rows,
    search,
    pondFilter,
    statusFilter,
    assigneeFilter,
    sort,
  ]);

  // ====================================================
  // PAGINATION
  // ====================================================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredRows.length / PAGE_SIZE)
  );

  const currentPage = Math.min(page, totalPages);

  const pageRows = filteredRows.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const firstRow =
    filteredRows.length === 0
      ? 0
      : (currentPage - 1) * PAGE_SIZE + 1;

  const lastRow = Math.min(
    currentPage * PAGE_SIZE,
    filteredRows.length
  );

  // ====================================================
  // SORT HANDLER
  // ====================================================

  function changeSort(
    key: typeof sort.key
  ) {
    setSort((current) => ({
      key,
      direction:
        current.key === key && current.direction === "asc"
          ? "desc"
          : "asc",
    }));
  }

  // ====================================================
  // RESET FILTERS
  // ====================================================

  function resetPage() {
    setPage(1);
  }

  // ====================================================
  // FORM HANDLER
  // ====================================================

  function updateForm<K extends keyof FormState>(
    key: K,
    value: FormState[K]
  ) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function openCreate() {
    setForm({ ...INITIAL_FORM });
    setFormError("");
    setShowCreate(true);
  }

  function closeCreate() {
    if (saving) return;

    setShowCreate(false);
    setFormError("");
    setForm({ ...INITIAL_FORM });
  }

  // ====================================================
  // CREATE REMINDER
  // ====================================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setSaving(true);
    setFormError("");
    setError("");

    try {
      const name = form.name.trim();
      const task = form.maintenanceTask.trim();

      if (!name || !task) {
        throw new Error(
          "Nama pengingat dan aktivitas wajib diisi."
        );
      }

      const payload: Record<string, unknown> = {
        name,
        triggerType: form.triggerType,
        pondId: form.pondId || null,

        maintenanceTask: task,

        assignedToId: form.assignedToId || null,

        actionMode: form.actionMode,

        instruction: form.instruction.trim() || null,
      };

      // ----------------------------------------------
      // WATER QUALITY TRIGGER
      // ----------------------------------------------

      if (form.triggerType === "WATER_QUALITY") {
        if (!form.pondId) {
          throw new Error("Kolam wajib dipilih.");
        }

        const threshold = Number(form.threshold);

        if (
          form.threshold === "" ||
          !Number.isFinite(threshold)
        ) {
          throw new Error("Nilai ambang batas tidak valid.");
        }

        payload.parameter = form.parameter;

        // minimumValue = batas bawah normal.
        // maximumValue = batas atas normal.
        //
        // Nilai di bawah minimum atau di atas maximum
        // akan dianggap perlu tindakan oleh FR-1.

        payload.minimumValue =
          form.thresholdDirection === "BELOW"
            ? threshold
            : null;

        payload.maximumValue =
          form.thresholdDirection === "ABOVE"
            ? threshold
            : null;
      }

      // ----------------------------------------------
      // MAINTENANCE SCHEDULE
      // ----------------------------------------------

      if (
        form.triggerType === "MAINTENANCE_SCHEDULE"
      ) {
        if (!form.pondId) {
          throw new Error("Kolam wajib dipilih.");
        }

        if (!form.scheduledAt) {
          throw new Error("Tanggal dan waktu wajib diisi.");
        }

        payload.scheduledAt =
          toJakartaISO(form.scheduledAt);

        payload.scheduleTimezone = "Asia/Jakarta";

        payload.repeatIntervalMinutes =
          form.repeatIntervalMinutes
            ? Number(form.repeatIntervalMinutes)
            : null;
      }

      // ----------------------------------------------
      // INVENTORY LOW
      // ----------------------------------------------

      if (form.triggerType === "INVENTORY_LOW") {
        if (!form.triggerItemId) {
          throw new Error("Barang pemicu wajib dipilih.");
        }

        payload.triggerItemId = form.triggerItemId;
      }

      // ----------------------------------------------
      // AUTOMATIC FEEDER
      // ----------------------------------------------

      if (form.actionMode !== "MANUAL") {
        if (
          !form.feederDeviceId ||
          !form.feedItemId ||
          !form.throwCount
        ) {
          throw new Error(
            "Perangkat feeder, pakan, dan jumlah lemparan wajib diisi untuk tindakan otomatis."
          );
        }

        payload.feederDeviceId = form.feederDeviceId;
        payload.feedItemId = form.feedItemId;
        payload.throwCount = Number(form.throwCount);
      }

      const response = await fetch("/api/reminders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(
          json.message || "Gagal menyimpan pengingat."
        );
      }

      setShowCreate(false);
      setForm({ ...INITIAL_FORM });
      setPage(1);

      setNotice("Pengingat berhasil ditambahkan.");

      await load();

    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan pengingat."
      );
    } finally {
      setSaving(false);
    }
  }

  // ====================================================
  // TOGGLE STATUS
  // ====================================================

  async function toggleStatus(rule: ReminderRule) {
    setPendingId(rule.id);
    setError("");

    try {
      const response = await fetch(
        `/api/reminders/${rule.id}`,
        {
          method: "PATCH",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            isActive: !rule.isActive,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Gagal mengubah status pengingat."
        );
      }

      setRows((current) =>
        current.map((item) =>
          item.id === rule.id
            ? { ...item, isActive: !rule.isActive }
            : item
        )
      );

      setNotice(
        !rule.isActive
          ? "Pengingat berhasil diaktifkan."
          : "Pengingat berhasil dinonaktifkan."
      );

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengubah status."
      );
    } finally {
      setPendingId(null);
    }
  }

  // ====================================================
  // DELETE / ARCHIVE
  // ====================================================

  async function deleteRule(rule: ReminderRule) {
    const confirmed = window.confirm(
      `Hapus pengingat "${rule.name}"?\n\nJika sudah memiliki riwayat notifikasi, aturan akan dinonaktifkan agar histori tetap tersimpan.`
    );

    if (!confirmed) return;

    setPendingId(rule.id);
    setError("");

    try {
      const response = await fetch(
        `/api/reminders/${rule.id}`,
        {
          method: "DELETE",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Gagal menghapus pengingat."
        );
      }

      setNotice(
        result.archived
          ? "Pengingat memiliki histori dan berhasil dinonaktifkan."
          : "Pengingat berhasil dihapus."
      );

      await load();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menghapus pengingat."
      );
    } finally {
      setPendingId(null);
    }
  }

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="space-y-4">

      {/* ============================================== */}
      {/* PAGE TITLE */}
      {/* ============================================== */}

      <section className="
        flex min-h-[110px]
        flex-wrap items-center
        justify-between gap-4
        rounded-xl border border-slate-200
        bg-white px-6 py-5
        shadow-[0_1px_2px_rgba(15,23,42,0.04)]
      ">

        <h2 className="
          text-[20px] font-bold
          tracking-tight text-slate-900
          sm:text-[23px]
        ">
          Daftar Aturan & Ambang Batas Seluruh Kolam Tambak
        </h2>

        <Link
          href="/reminders/new"
          className="
    inline-flex h-9 shrink-0
    items-center gap-2
    rounded-lg bg-[#0866FF]
    px-4 text-[13px]
    font-medium text-white
    transition hover:bg-blue-700
  "
        >
          <Plus size={17} />
          Tambah Pengingat
        </Link>

      </section>

      {/* ============================================== */}
      {/* NOTICE */}
      {/* ============================================== */}

      {notice && (
        <div className="
          flex items-center justify-between
          rounded-lg border border-green-200
          bg-green-50 px-4 py-3
          text-sm text-green-700
        ">
          <span>{notice}</span>

          <button
            type="button"
            onClick={() => setNotice("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div className="
          flex items-center gap-2
          rounded-lg border border-red-200
          bg-red-50 px-4 py-3
          text-sm text-red-700
        ">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* ============================================== */}
      {/* FILTER TOOLBAR */}
      {/* ============================================== */}

      <section className="
        flex flex-wrap items-center
        gap-2.5 rounded-xl
        border border-slate-300
        bg-white p-4
      ">

        {/* SEARCH */}
        <div className="
          relative min-w-[200px]
          flex-1 lg:max-w-[420px]
        ">
          <Search
            size={15}
            className="
              absolute left-3 top-1/2
              -translate-y-1/2
              text-slate-400
            "
          />

          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              resetPage();
            }}
            placeholder="Cari aktivitas, catatan, atau ID..."
            className="
              h-[36px] w-full rounded-lg
              border border-slate-300
              bg-[#fafafa] pl-9 pr-3
              text-[12px] outline-none
              placeholder:text-slate-400
              focus:border-blue-400
              focus:ring-2 focus:ring-blue-50
            "
          />
        </div>

        {/* POND FILTER */}
        <select
          value={pondFilter}
          onChange={(event) => {
            setPondFilter(event.target.value);
            resetPage();
          }}
          className="
            h-[40px] min-w-[150px]
            rounded-lg border border-slate-300
            bg-white px-3 text-[12px]
            text-slate-700 outline-none
            focus:border-blue-400
          "
        >
          <option value="ALL">Semua Kolam</option>

          {ponds.map((pond) => (
            <option key={pond.id} value={pond.id}>
              {pond.name}
            </option>
          ))}
        </select>

        {/* STATUS FILTER */}
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            resetPage();
          }}
          className="
            h-[40px] min-w-[150px]
            rounded-lg border border-slate-300
            bg-white px-3 text-[12px]
            text-slate-700 outline-none
            focus:border-blue-400
          "
        >
          <option value="ALL">Semua Status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="INACTIVE">Nonaktif</option>
        </select>

        {/* ASSIGNEE FILTER */}
        <select
          value={assigneeFilter}
          onChange={(event) => {
            setAssigneeFilter(event.target.value);
            resetPage();
          }}
          className="
            h-[40px] min-w-[150px]
            rounded-lg border border-slate-300
            bg-white px-3 text-[12px]
            text-slate-700 outline-none
            focus:border-blue-400
          "
        >
          <option value="ALL">Semua Petugas</option>
          <option value="UNASSIGNED">Belum Ditugaskan</option>

          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>

      </section>

      {/* ============================================== */}
      {/* TABLE */}
      {/* ============================================== */}

      <section
        className="
    w-full min-w-0 max-w-none
    overflow-hidden rounded-xl
    border border-[#e7eef9]
    bg-white
    shadow-[0_1px_3px_rgba(15,23,42,0.05)]
  "
      >
        <div className="w-full min-w-0 overflow-x-auto">
          <table
            className="
        w-full min-w-[930px]
        table-fixed border-collapse
        text-left
      "
          >
            {/* ============================================ */}
            {/* COLUMN WIDTH */}
            {/* ============================================ */}

            <colgroup>
              <col className="w-[21%]" />
              <col className="w-[16%]" />
              <col className="w-[23%]" />
              <col className="w-[18%]" />
              <col className="w-[11%]" />
              <col className="w-[11%]" />
            </colgroup>

            {/* ============================================ */}
            {/* TABLE HEADER */}
            {/* ============================================ */}

            <thead className="bg-[#eaf1fc]">
              <tr className="h-[58px]">
                <SortHeader
                  label="Nama Pengingat"
                  sortKey="name"
                  activeSortKey={sort.key}
                  onSort={changeSort}
                  className=""
                />

                <SortHeader
                  label="Kolam"
                  sortKey="pond"
                  activeSortKey={sort.key}
                  onSort={changeSort}
                  className="border-l border-blue-100"
                />

                <SortHeader
                  label="Kondisi Trigger"
                  sortKey="trigger"
                  activeSortKey={sort.key}
                  onSort={changeSort}
                  className="border-l border-blue-100"
                />

                <SortHeader
                  label="Aktivitas"
                  sortKey="activity"
                  activeSortKey={sort.key}
                  onSort={changeSort}
                  className="border-l border-blue-100"
                />

                <SortHeader
                  label="Status"
                  sortKey="status"
                  activeSortKey={sort.key}
                  onSort={changeSort}
                  className="border-l border-blue-100"
                />

                <th
                  className="
              border-l border-blue-100
              px-4 py-4
            "
                >
                  <span
                    className="
                inline-flex items-center gap-2
                text-[11px] font-semibold
                uppercase tracking-wide
                text-slate-600
              "
                  >
                    <ArrowUpDown size={17} />
                    Aksi
                  </span>
                </th>
              </tr>
            </thead>

            {/* ============================================ */}
            {/* TABLE BODY */}
            {/* ============================================ */}

            <tbody className="divide-y divide-blue-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="
                h-48 text-center
                text-sm text-slate-500
              "
                  >
                    <RefreshCw
                      size={20}
                      className="
                  mx-auto mb-2 animate-spin
                  text-blue-500
                "
                    />

                    Memuat data pengingat...
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="h-56 px-5 text-center"
                  >
                    <CalendarClock
                      size={32}
                      className="
                  mx-auto mb-3
                  text-slate-300
                "
                    />

                    <p
                      className="
                  text-sm font-semibold
                  text-slate-700
                "
                    >
                      Tidak ada data pengingat
                    </p>

                    <p
                      className="
                  mt-1 text-xs
                  text-slate-500
                "
                    >
                      Tambahkan aturan baru atau ubah filter pencarian.
                    </p>
                  </td>
                </tr>
              ) : (
                pageRows.map((rule) => (
                  <tr
                    key={rule.id}
                    className={`
                h-[92px]
                transition-colors
                hover:bg-slate-50
                ${rule.isActive
                        ? "bg-white"
                        : "bg-[#f8f8f8]"
                      }
              `}
                  >
                    {/* ====================================== */}
                    {/* NAMA PENGINGAT */}
                    {/* ====================================== */}

                    <td
                      className="
                  border-r border-slate-200
                  px-5 py-4
                  align-middle
                  text-[13px] font-semibold
                  text-slate-800
                "
                    >
                      <div className="w-full min-w-0 break-words">
                        {rule.name}
                      </div>
                    </td>

                    {/* ====================================== */}
                    {/* KOLAM */}
                    {/* ====================================== */}

                    <td
                      className="
                  border-r border-slate-200
                  px-4 py-4
                  align-middle
                  text-[13px] text-slate-800
                "
                    >
                      {rule.pond ? (
                        <div className="w-full min-w-0">
                          <p className="break-words font-medium">
                            {rule.pond.name}
                          </p>

                          {rule.pond.description && (
                            <p
                              className="
                          mt-0.5 w-full
                          break-words
                          text-slate-600
                        "
                            >
                              {rule.pond.description}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500">
                          Seluruh Tambak
                        </span>
                      )}
                    </td>

                    {/* ====================================== */}
                    {/* KONDISI TRIGGER */}
                    {/* ====================================== */}

                    <td
                      className="
                  border-r border-slate-200
                  px-4 py-4
                  text-center align-middle
                "
                    >
                      <span
                        className={`
                    inline-block max-w-full
                    break-words
                    rounded-md border
                    px-2.5 py-1.5
                    text-[11px] leading-relaxed
                    ${getTriggerStyle(rule)}
                  `}
                      >
                        {getTriggerSummary(rule)}
                      </span>
                    </td>

                    {/* ====================================== */}
                    {/* AKTIVITAS */}
                    {/* ====================================== */}

                    <td
                      className="
                  border-r border-slate-200
                  px-4 py-4
                  align-middle
                  text-[13px] text-slate-800
                "
                    >
                      <div
                        className="
                    w-full min-w-0
                    break-words
                    leading-relaxed
                  "
                      >
                        {getActivitySummary(rule)}
                      </div>

                      {rule.assignedTo && (
                        <p
                          className="
                      mt-1 break-words
                      text-[10px]
                      text-slate-400
                    "
                        >
                          {rule.assignedTo.name}
                        </p>
                      )}
                    </td>

                    {/* ====================================== */}
                    {/* STATUS */}
                    {/* ====================================== */}

                    <td
                      className="
                  border-r border-slate-200
                  px-3 py-4
                  text-center align-middle
                "
                    >
                      <button
                        type="button"
                        role="switch"
                        aria-label={
                          rule.isActive
                            ? `Nonaktifkan ${rule.name}`
                            : `Aktifkan ${rule.name}`
                        }
                        aria-checked={rule.isActive}
                        disabled={pendingId === rule.id}
                        onClick={() => void toggleStatus(rule)}
                        className={`
                    relative inline-flex
                    h-[17px] w-[34px]
                    items-center rounded-full
                    transition-colors
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                    ${rule.isActive
                            ? "bg-[#40D85A]"
                            : "bg-[#A3A3A3]"
                          }
                  `}
                      >
                        <span
                          className={`
                      absolute left-0
                      h-[13px] w-[13px]
                      rounded-full bg-white
                      shadow-sm
                      transition-transform
                      ${rule.isActive
                              ? "translate-x-[19px]"
                              : "translate-x-[2px]"
                            }
                    `}
                        />
                      </button>
                    </td>

                    {/* ====================================== */}
                    {/* AKSI */}
                    {/* ====================================== */}

                    <td
                      className="
                  px-4 py-4
                  text-center align-middle
                "
                    >
                      <div
                        className="
                    flex w-full items-center
                    justify-center gap-2
                  "
                      >
                        {/* LIHAT DETAIL */}

                        <Link
                          href={`/reminders/${rule.id}/edit`}
                          title="Edit pengingat"
                          aria-label={`Edit ${rule.name}`}
                          className="
                      rounded-md p-1.5
                      text-slate-600
                      transition-colors
                      hover:bg-blue-50
                      hover:text-blue-600
                    "
                        >
                          <Eye size={17} />
                        </Link>

                        {/* HAPUS PENGINGAT */}

                        <button
                          type="button"
                          disabled={pendingId === rule.id}
                          onClick={() => void deleteRule(rule)}
                          title="Hapus pengingat"
                          aria-label={`Hapus ${rule.name}`}
                          className="
                      rounded-md p-1.5
                      text-slate-600
                      transition-colors
                      hover:bg-red-50
                      hover:text-red-600
                      disabled:cursor-not-allowed
                      disabled:opacity-40
                    "
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* ============================================ */}
        {/* PAGINATION */}
        {/* ============================================ */}

        <div
          className="
      flex w-full flex-wrap
      items-center justify-between
      gap-3
      border-t border-blue-100
      bg-white px-5 py-4
    "
        >
          {/* INFORMASI JUMLAH DATA */}

          <p className="text-[11px] text-slate-500">
            Menampilkan{" "}
            <strong className="text-slate-700">
              {firstRow}
            </strong>
            {" "}sampai{" "}
            <strong className="text-slate-700">
              {lastRow}
            </strong>
            {" "}dari{" "}
            <strong className="text-slate-700">
              {filteredRows.length}
            </strong>
            {" "}data jadwal & pengingat
          </p>

          {/* NAVIGASI HALAMAN */}

          <div className="flex flex-wrap items-center gap-1.5">
            {/* SEBELUMNYA */}

            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
              className="
          inline-flex h-8 items-center
          gap-1 rounded-lg border
          border-slate-200 px-3
          text-[11px] text-slate-600
          transition-colors
          hover:bg-slate-50
          disabled:cursor-not-allowed
          disabled:opacity-40
        "
            >
              <ChevronLeft size={14} />
              Sebelumnya
            </button>

            {/* NOMOR HALAMAN */}

            {Array.from(
              { length: totalPages },
              (_, index) => index + 1
            )
              .filter((number) => {
                return (
                  number === 1 ||
                  number === totalPages ||
                  Math.abs(number - currentPage) <= 1
                );
              })
              .map((number) => (
                <button
                  type="button"
                  key={number}
                  onClick={() => setPage(number)}
                  aria-current={
                    currentPage === number
                      ? "page"
                      : undefined
                  }
                  className={`
              h-8 min-w-8 rounded-lg
              border px-2 text-[12px]
              transition-colors
              ${currentPage === number
                      ? "border-blue-600 bg-blue-600 font-semibold text-white"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                    }
            `}
                >
                  {number}
                </button>
              ))}

            {/* SELANJUTNYA */}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
              className="
          inline-flex h-8 items-center
          gap-1 rounded-lg border
          border-slate-200 px-3
          text-[11px] text-slate-700
          transition-colors
          hover:bg-slate-50
          disabled:cursor-not-allowed
          disabled:opacity-40
        "
            >
              Selanjutnya
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>

      {/* ============================================== */}
      {/* CREATE REMINDER MODAL */}
      {/* ============================================== */}

      {showCreate && (

        <div
          className="
            fixed inset-0 z-[100]
            flex items-center justify-center
            bg-slate-950/40 p-4
          "
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeCreate();
            }
          }}
        >

          <form
            onSubmit={handleSubmit}
            className="
              flex max-h-[92vh] w-full
              max-w-[680px] flex-col
              overflow-hidden rounded-xl
              bg-white shadow-2xl
            "
          >

            {/* MODAL HEADER */}
            <div className="
              flex items-center justify-between
              border-b border-slate-200
              px-6 py-4
            ">
              <div>
                <h3 className="
                  text-[17px] font-bold
                  text-slate-900
                ">
                  Tambah Pengingat
                </h3>

                <p className="
                  mt-1 text-xs text-slate-500
                ">
                  Konfigurasi aturan dan tindakan pemeliharaan kolam.
                </p>
              </div>

              <button
                type="button"
                onClick={closeCreate}
                className="
                  rounded-lg p-2
                  text-slate-400
                  hover:bg-slate-100
                "
              >
                <X size={19} />
              </button>
            </div>

            {/* MODAL BODY */}
            <div className="
              flex-1 space-y-5
              overflow-y-auto p-6
            ">

              {formError && (
                <div className="
                  rounded-lg border border-red-200
                  bg-red-50 px-3 py-2.5
                  text-xs text-red-700
                ">
                  {formError}
                </div>
              )}

              {/* IDENTITAS */}
              <section className="space-y-3">

                <h4 className="
                  text-sm font-bold text-slate-800
                ">
                  1. Identitas Pengingat
                </h4>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    Nama Jadwal / Pengingat *
                  </span>

                  <input
                    required
                    value={form.name}
                    onChange={(e) =>
                      updateForm("name", e.target.value)
                    }
                    placeholder="Contoh: Ganti Air Kolam 1"
                    className="
                      h-10 w-full rounded-lg
                      border border-slate-300
                      px-3 text-sm outline-none
                      focus:border-blue-500
                    "
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    Jenis Pemicu *
                  </span>

                  <select
                    value={form.triggerType}
                    onChange={(e) =>
                      updateForm(
                        "triggerType",
                        e.target.value as TriggerType
                      )
                    }
                    className="
                      h-10 w-full rounded-lg
                      border border-slate-300
                      bg-white px-3 text-sm
                    "
                  >
                    <option value="WATER_QUALITY">
                      Kondisi Kualitas Air
                    </option>

                    <option value="MAINTENANCE_SCHEDULE">
                      Jadwal Pemeliharaan
                    </option>

                    <option value="INVENTORY_LOW">
                      Stok Minimum
                    </option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    Pilih Kolam Sasaran
                    {form.triggerType !== "INVENTORY_LOW" && " *"}
                  </span>

                  <select
                    required={
                      form.triggerType !== "INVENTORY_LOW"
                    }
                    value={form.pondId}
                    onChange={(e) =>
                      updateForm("pondId", e.target.value)
                    }
                    className="
                      h-10 w-full rounded-lg
                      border border-slate-300
                      bg-white px-3 text-sm
                    "
                  >
                    <option value="">Pilih Kolam</option>

                    {ponds.map((pond) => (
                      <option key={pond.id} value={pond.id}>
                        {pond.name}
                        {pond.description
                          ? ` (${pond.description})`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>

              </section>

              {/* WATER QUALITY */}
              {form.triggerType === "WATER_QUALITY" && (

                <section className="
                  space-y-3 rounded-xl
                  border border-blue-100
                  bg-blue-50/30 p-4
                ">

                  <h4 className="
                    text-sm font-bold text-slate-800
                  ">
                    2. Kondisi Parameter Sensor
                  </h4>

                  <div className="
                    grid grid-cols-1 gap-3
                    sm:grid-cols-3
                  ">

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold">
                        Parameter
                      </span>

                      <select
                        value={form.parameter}
                        onChange={(e) =>
                          updateForm(
                            "parameter",
                            e.target.value as Parameter
                          )
                        }
                        className="
                          h-10 w-full rounded-lg
                          border border-slate-300
                          bg-white px-2 text-sm
                        "
                      >
                        <option value="PH">pH Air</option>
                        <option value="TEMPERATURE">Suhu Air</option>
                        <option value="TDS">TDS Air</option>
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold">
                        Kondisi
                      </span>

                      <select
                        value={form.thresholdDirection}
                        onChange={(e) =>
                          updateForm(
                            "thresholdDirection",
                            e.target.value as "ABOVE" | "BELOW"
                          )
                        }
                        className="
                          h-10 w-full rounded-lg
                          border border-slate-300
                          bg-white px-2 text-sm
                        "
                      >
                        <option value="ABOVE">
                          Lebih dari (&gt;)
                        </option>

                        <option value="BELOW">
                          Kurang dari (&lt;)
                        </option>
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold">
                        Nilai Ambang *
                      </span>

                      <input
                        type="number"
                        step="any"
                        required
                        value={form.threshold}
                        onChange={(e) =>
                          updateForm("threshold", e.target.value)
                        }
                        placeholder="Contoh: 50"
                        className="
                          h-10 w-full rounded-lg
                          border border-slate-300
                          bg-white px-3 text-sm
                        "
                      />
                    </label>

                  </div>

                  <p className="
                    text-[11px] leading-relaxed
                    text-slate-500
                  ">
                    Nilai di luar ambang batas yang dikonfigurasi
                    akan ditandai sebagai Perlu Tindakan pada
                    halaman Monitoring Kualitas Air.
                  </p>

                </section>
              )}

              {/* SCHEDULE */}
              {form.triggerType === "MAINTENANCE_SCHEDULE" && (

                <section className="
                  space-y-3 rounded-xl
                  border border-blue-100
                  bg-blue-50/30 p-4
                ">

                  <h4 className="
                    text-sm font-bold text-slate-800
                  ">
                    2. Konfigurasi Jadwal
                  </h4>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold">
                      Tanggal dan Waktu Mulai *
                    </span>

                    <input
                      required
                      type="datetime-local"
                      value={form.scheduledAt}
                      onChange={(e) =>
                        updateForm("scheduledAt", e.target.value)
                      }
                      className="
                        h-10 w-full rounded-lg
                        border border-slate-300
                        bg-white px-3 text-sm
                      "
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold">
                      Interval Pengulangan
                    </span>

                    <select
                      value={form.repeatIntervalMinutes}
                      onChange={(e) =>
                        updateForm(
                          "repeatIntervalMinutes",
                          e.target.value
                        )
                      }
                      className="
                        h-10 w-full rounded-lg
                        border border-slate-300
                        bg-white px-3 text-sm
                      "
                    >
                      <option value="">
                        Tidak berulang
                      </option>

                      <option value="1440">
                        Setiap hari
                      </option>

                      <option value="4320">
                        Setiap 3 hari
                      </option>

                      <option value="10080">
                        Setiap 7 hari
                      </option>

                      <option value="20160">
                        Setiap 14 hari
                      </option>
                    </select>
                  </label>

                  <p className="
                    text-[11px] text-slate-500
                  ">
                    Zona waktu jadwal menggunakan WIB
                    (Asia/Jakarta).
                  </p>

                </section>
              )}

              {/* INVENTORY */}
              {form.triggerType === "INVENTORY_LOW" && (

                <section className="
                  space-y-3 rounded-xl
                  border border-blue-100
                  bg-blue-50/30 p-4
                ">

                  <h4 className="
                    text-sm font-bold text-slate-800
                  ">
                    2. Kondisi Persediaan
                  </h4>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold">
                      Barang Pemicu *
                    </span>

                    <select
                      required
                      value={form.triggerItemId}
                      onChange={(e) =>
                        updateForm(
                          "triggerItemId",
                          e.target.value
                        )
                      }
                      className="
                        h-10 w-full rounded-lg
                        border border-slate-300
                        bg-white px-3 text-sm
                      "
                    >
                      <option value="">Pilih Barang</option>

                      {inventoryItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — batas minimum{" "}
                          {formatNumber(item.minimumStock)} {item.unit}
                        </option>
                      ))}
                    </select>
                  </label>

                  <p className="
                    text-[11px] text-slate-500
                  ">
                    Aturan akan menggunakan minimumStock
                    dari data barang pada FR-6.
                  </p>

                </section>
              )}

              {/* ACTION */}
              <section className="space-y-3">

                <h4 className="
                  text-sm font-bold text-slate-800
                ">
                  {form.triggerType === "WATER_QUALITY" ||
                    form.triggerType === "MAINTENANCE_SCHEDULE"
                    ? "3. Tindakan dan Penugasan"
                    : "3. Tindakan dan Penugasan"}
                </h4>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    Aktivitas / Tindakan *
                  </span>

                  <input
                    required
                    value={form.maintenanceTask}
                    onChange={(e) =>
                      updateForm(
                        "maintenanceTask",
                        e.target.value
                      )
                    }
                    placeholder="Contoh: Ganti Air"
                    className="
                      h-10 w-full rounded-lg
                      border border-slate-300
                      px-3 text-sm
                    "
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    Petugas Penanggung Jawab
                  </span>

                  <select
                    value={form.assignedToId}
                    onChange={(e) =>
                      updateForm("assignedToId", e.target.value)
                    }
                    className="
                      h-10 w-full rounded-lg
                      border border-slate-300
                      bg-white px-3 text-sm
                    "
                  >
                    <option value="">Belum ditentukan</option>

                    {users.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name} ({user.role})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    Mode Tindakan
                  </span>

                  <select
                    value={form.actionMode}
                    onChange={(e) =>
                      updateForm(
                        "actionMode",
                        e.target.value as ActionMode
                      )
                    }
                    className="
                      h-10 w-full rounded-lg
                      border border-slate-300
                      bg-white px-3 text-sm
                    "
                  >
                    <option value="MANUAL">Manual</option>
                    <option value="AUTOMATIC">Otomatis</option>
                    <option value="BOTH">Manual dan Otomatis</option>
                  </select>
                </label>

                {form.actionMode !== "MANUAL" && (

                  <div className="
                    grid grid-cols-1 gap-3
                    rounded-lg border border-slate-200
                    bg-slate-50 p-3 sm:grid-cols-2
                  ">

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold">
                        Perangkat Feeder *
                      </span>

                      <select
                        required
                        value={form.feederDeviceId}
                        onChange={(e) =>
                          updateForm(
                            "feederDeviceId",
                            e.target.value
                          )
                        }
                        className="
                          h-10 w-full rounded-lg
                          border border-slate-300
                          bg-white px-2 text-xs
                        "
                      >
                        <option value="">Pilih Feeder</option>

                        {feederDevices.map((device) => (
                          <option key={device.id} value={device.id}>
                            {device.name} — {device.pond?.name ?? "Belum terhubung"}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs font-semibold">
                        Jenis Pakan *
                      </span>

                      <select
                        required
                        value={form.feedItemId}
                        onChange={(e) =>
                          updateForm("feedItemId", e.target.value)
                        }
                        className="
                          h-10 w-full rounded-lg
                          border border-slate-300
                          bg-white px-2 text-xs
                        "
                      >
                        <option value="">Pilih Pakan</option>

                        {inventoryItems.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} ({item.unit})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1.5 sm:col-span-2">
                      <span className="text-xs font-semibold">
                        Jumlah Lemparan *
                      </span>

                      <input
                        type="number"
                        min="1"
                        required
                        value={form.throwCount}
                        onChange={(e) =>
                          updateForm("throwCount", e.target.value)
                        }
                        className="
                          h-10 w-full rounded-lg
                          border border-slate-300
                          bg-white px-3 text-sm
                        "
                      />
                    </label>

                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold">
                    Catatan / Instruksi Tindakan
                  </span>

                  <textarea
                    rows={3}
                    value={form.instruction}
                    onChange={(e) =>
                      updateForm("instruction", e.target.value)
                    }
                    placeholder="Tuliskan instruksi pelaksanaan..."
                    className="
                      w-full rounded-lg
                      border border-slate-300
                      px-3 py-2.5 text-sm
                    "
                  />
                </label>

              </section>

            </div>

            {/* MODAL FOOTER */}
            <div className="
              flex items-center justify-end
              gap-2 border-t border-slate-200
              bg-white px-6 py-4
            ">

              <button
                type="button"
                onClick={closeCreate}
                disabled={saving}
                className="
                  rounded-lg border border-slate-300
                  px-4 py-2.5 text-xs
                  text-slate-600 hover:bg-slate-50
                "
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={saving}
                className="
                  inline-flex items-center
                  gap-2 rounded-lg bg-blue-600
                  px-4 py-2.5 text-xs
                  font-semibold text-white
                  hover:bg-blue-700
                  disabled:opacity-50
                "
              >
                <Save size={15} />
                {saving ? "Menyimpan..." : "Simpan Pengingat"}
              </button>

            </div>

          </form>

        </div>
      )}

      {/* ============================================== */}
      {/* DETAIL MODAL */}
      {/* ============================================== */}

      {selectedRule && (

        <div
          className="
            fixed inset-0 z-[100]
            flex items-center justify-center
            bg-slate-950/40 p-4
          "
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedRule(null);
            }
          }}
        >

          <div className="
            max-h-[90vh] w-full
            max-w-[560px] overflow-y-auto
            rounded-xl bg-white shadow-2xl
          ">

            <div className="
              flex items-center justify-between
              border-b border-slate-200
              px-6 py-4
            ">
              <h3 className="
                text-base font-bold text-slate-900
              ">
                Detail Pengingat
              </h3>

              <button
                type="button"
                onClick={() => setSelectedRule(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 p-6">

              <div>
                <p className="text-[11px] text-slate-500">
                  Nama Pengingat
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {selectedRule.name}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">

                <div>
                  <p className="text-[11px] text-slate-500">
                    Kolam
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedRule.pond?.name ?? "Seluruh Tambak"}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500">
                    Status
                  </p>
                  <p className={`
                    mt-1 text-sm font-semibold
                    ${selectedRule.isActive
                      ? "text-green-600"
                      : "text-slate-400"
                    }
                  `}>
                    {selectedRule.isActive ? "Aktif" : "Nonaktif"}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500">
                    Kondisi Trigger
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {getTriggerSummary(selectedRule)}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500">
                    Aktivitas
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {getActivitySummary(selectedRule)}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500">
                    Petugas
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedRule.assignedTo?.name ?? "Belum ditugaskan"}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500">
                    Mode Tindakan
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedRule.actionMode}
                  </p>
                </div>

              </div>

              {selectedRule.scheduledAt && (
                <div>
                  <p className="text-[11px] text-slate-500">
                    Jadwal Berikutnya
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {formatDate(selectedRule.nextRunAt ?? selectedRule.scheduledAt)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {getScheduleSummary(selectedRule)}
                  </p>
                </div>
              )}

              {selectedRule.instruction && (
                <div>
                  <p className="text-[11px] text-slate-500">
                    Instruksi Tindakan
                  </p>
                  <p className="
                    mt-1 whitespace-pre-wrap
                    rounded-lg bg-slate-50 p-3
                    text-sm leading-relaxed text-slate-700
                  ">
                    {selectedRule.instruction}
                  </p>
                </div>
              )}

              {selectedRule.feedItem && (
                <div>
                  <p className="text-[11px] text-slate-500">
                    Barang Pakan
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedRule.feedItem.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {selectedRule.throwCount ?? 0} lemparan
                  </p>
                </div>
              )}

              <div className="
                rounded-lg border border-blue-100
                bg-blue-50/40 p-3
              ">
                <p className="text-xs text-slate-600">
                  Total riwayat notifikasi
                </p>
                <p className="
                  mt-1 text-xl font-bold text-blue-700
                ">
                  {selectedRule._count.events}
                </p>
              </div>

            </div>

            <div className="
              flex justify-end border-t
              border-slate-200 px-6 py-4
            ">
              <button
                type="button"
                onClick={() => setSelectedRule(null)}
                className="
                  rounded-lg bg-blue-600
                  px-5 py-2.5 text-xs
                  font-semibold text-white
                  hover:bg-blue-700
                "
              >
                Tutup
              </button>
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
