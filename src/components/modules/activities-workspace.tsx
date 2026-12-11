"use client";

import { useRouter } from "next/navigation";
import { notifyApp } from "@/lib/app-toast";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  Filter,
  Package,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";

type PondOption = { id: string; name: string };
type UserOption = { id: string; name: string; role: string };
type DeviceOption = { id: string; name: string; type: string; pondId: string | null };
type InventoryOption = {
  id: string;
  name: string;
  unit: string;
  currentStock: string;
  minimumStock: string;
};

export type ReminderContext = {
  id: string;
  pondId: string | null;
  pondName: string | null;
  triggerType: string;
  reason: string;
  occurredAt: string;
  parameter: string | null;
  observedValue: string | null;
  minimumValue: string | null;
  maximumValue: string | null;
  maintenanceTask: string | null;
  itemName: string | null;
  stockAtTrigger: string | null;
  minimumStockAtTrigger: string | null;
  unitAtTrigger: string | null;
  instruction: string | null;
  assignedToId: string | null;
  assignedToName: string | null;
  actionMode?: string | null;
  feederDeviceId?: string | null;
  feederDeviceName?: string | null;
  triggerItemId: string | null;
  inventoryActions: Array<{ itemId: string; itemName: string; direction: "IN" | "OUT"; quantity: string; note: string }>;
};

type MovementRow = {
  id: string;
  itemId: string;
  direction: "IN" | "OUT";
  quantity: string;
  note: string;
  file: File | null;
  savedMovementId?: string;
};

type ExpenseDraft = {
  id: string;
  category: string;
  amount: string;
  spentAt: string;
  description: string;
};

export type ActivityRow = {
  id: string;
  pondId: string;
  title: string;
  activityType: string;
  source: string;
  status: string;
  activityAt: string;
  instruction: string | null;
  description: string | null;
  assignedToId: string | null;
  performedById: string | null;
  responsibleDeviceId: string | null;
  performedAt: string | null;
  actionTaken: string | null;
  result: string | null;
  errorMessage: string | null;
  completedAt: string | null;
  pond?: PondOption | null;
  assignedTo?: { id: string; name: string } | null;
  performedBy?: { id: string; name: string } | null;
  responsibleDevice?: { id: string; name: string; type: string } | null;
  createdBy?: { id: string; name: string } | null;
  reminderEvent?: {
    id: string;
    triggerType: string;
    reason: string;
    occurredAt: string;
    parameter?: string | null;
    observedValue?: string | null;
    minimumValueSnapshot?: string | null;
    maximumValueSnapshot?: string | null;
    maintenanceTaskSnapshot?: string | null;
    triggerItemNameSnapshot?: string | null;
    inventoryStockSnapshot?: string | null;
    inventoryMinimumSnapshot?: string | null;
    inventoryUnitSnapshot?: string | null;
  } | null;
  expenses?: Array<{
    id: string;
    category: string;
    amount: string | number;
    spentAt: string;
    description: string | null;
  }>;
  inventoryMovements?: Array<{
    id: string;
    direction: string;
    source: string;
    quantity: string | number;
    unitSnapshot: string;
    note: string | null;
    balanceBefore: string | number | null;
    balanceAfter: string | number | null;
    occurredAt: string;
    item?: { id: string; name: string; unit: string } | null;
    attachments?: Array<{ id: string; originalFileName: string; mimeType: string; sizeBytes: string | number }>;
  }>;
  statusHistory?: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    createdAt: string;
    changedBy?: { name: string } | null;
  }>;
  feederExecution?: {
    status: string;
    deviceCodeSnapshot: string;
    deviceNameSnapshot: string;
    errorCode: string | null;
    errorMessage: string | null;
  } | null;
};

type ActivityForm = {
  title: string;
  pondId: string;
  activityType: string;
  activityDate: string;
  startTime: string;
  completedAt: string;
  status: "TODO" | "IN_PROGRESS" | "COMPLETED";
  instruction: string;
  responsibleTarget: string;
  description: string;
  assignedToId: string;
  performedById: string;
  responsibleDeviceId: string;
  performedAt: string;
  actionTaken: string;
  result: string;
};

type ApiResponse<T> = {
  success?: boolean;
  message?: string;
  data?: T;
  movementIdByClientKey?: Record<string, string>;
};

type Props = {
  ponds: PondOption[];
  users: UserOption[];
  devices: DeviceOption[];
  inventoryItems: InventoryOption[];
  initialPondId: string;
  initialReminder: ReminderContext | null;
  currentUserId: string;
  initialActivityId?: string;
  initialInventoryItemId?: string;
  initialInventoryDirection?: "IN" | "OUT";
  returnTo?: string;
  view?: "list" | "form";
};

const ACTIVITY_TYPES = [
  { value: "FEEDING", label: "Pemberian Pakan" },
  { value: "WATER_CHANGE", label: "Pergantian Air" },
  { value: "WATER_ADDITION", label: "Penambahan Air" },
  { value: "AERATOR_USE", label: "Penggunaan Aerator" },
  { value: "POND_CLEANING", label: "Pembersihan Kolam" },
  { value: "WATER_QUALITY_CHECK", label: "Pemeriksaan Kualitas Air" },
  { value: "PROBIOTIC_TREATMENT", label: "Pemberian Probiotik" },
  { value: "FOLLOW_UP", label: "Tindak Lanjut" },
  { value: "INVENTORY_ADJUSTMENT", label: "Penyesuaian Persediaan" },
  { value: "OTHER", label: "Lainnya" },
] as const;

const ACTIVITY_STATUSES = [
  { value: "TODO", label: "Untuk Dilakukan" },
  { value: "IN_PROGRESS", label: "Sedang Dilakukan" },
  { value: "COMPLETED", label: "Selesai" },
] as const;

const EXPENSE_CATEGORIES = [
  { value: "FEED", label: "Pakan" },
  { value: "MEDICINE", label: "Obat / Probiotik" },
  { value: "ELECTRICITY", label: "Listrik" },
  { value: "MAINTENANCE", label: "Pemeliharaan" },
  { value: "EQUIPMENT", label: "Peralatan" },
  { value: "TRANSPORT", label: "Transportasi" },
  { value: "OTHER", label: "Lainnya" },
] as const;

function localDateTimeValue(date = new Date()): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function toLocalDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : localDateTimeValue(date);
}

function toIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function reminderResponsibleTarget(
  reminder: ReminderContext | null,
  currentUserId: string,
): string {
  if (reminder?.actionMode === "AUTOMATIC" && reminder.feederDeviceId) {
    return `DEVICE:${reminder.feederDeviceId}`;
  }

  if (reminder?.assignedToId) {
    return `USER:${reminder.assignedToId}`;
  }

  if (reminder?.feederDeviceId) {
    return `DEVICE:${reminder.feederDeviceId}`;
  }

  return currentUserId ? `USER:${currentUserId}` : "";
}

function createEmptyForm(
  pondId: string,
  reminder: ReminderContext | null,
): ActivityForm {
  // Tanggal, waktu mulai, dan waktu selesai selalu memakai waktu lokal saat
  // formulir dibuka. occurredAt tetap hanya menjadi waktu pemicu pengingat.
  const now = localDateTimeValue();
  const [activityDate, startTime] = now.split("T");
  const reminderTitle =
    reminder?.maintenanceTask?.trim() ||
    (reminder?.itemName
      ? `Pengadaan ${reminder.itemName}`
      : reminder?.parameter
        ? `Tindak Lanjut ${reminder.parameter}`
        : reminder?.reason?.slice(0, 150) || "Tindak Lanjut Pengingat");

  return {
    title: reminder ? reminderTitle : "",
    pondId: reminder?.pondId ?? pondId,
    activityType: reminder?.triggerType === "INVENTORY_LOW"
      ? "INVENTORY_ADJUSTMENT"
      : reminder
        ? inferActivityType(reminder.maintenanceTask ?? reminder.reason)
        : "OTHER",
    activityDate,
    startTime,
    completedAt: now,
    status: reminder ? "TODO" : "COMPLETED",
    instruction: reminder?.instruction ?? "",
    responsibleTarget: reminder?.actionMode === "AUTOMATIC" && reminder.feederDeviceId
      ? `DEVICE:${reminder.feederDeviceId}`
      : reminder?.assignedToId
        ? `USER:${reminder.assignedToId}`
        : reminder?.feederDeviceId
          ? `DEVICE:${reminder.feederDeviceId}`
          : "",
    description: reminder?.reason ?? "",
    assignedToId: reminder?.assignedToId ?? "",
    performedById: "",
    responsibleDeviceId: reminder?.feederDeviceId ?? "",
    performedAt: "",
    actionTaken: "",
    result: "",
  };
}
function newMovement(
  direction: "IN" | "OUT" = "OUT",
  itemId = "",
  quantity = "",
  note = "",
): MovementRow {
  return { id: crypto.randomUUID(), itemId, direction, quantity, note, file: null };
}

function newExpense(): ExpenseDraft {
  return { id: crypto.randomUUID(), category: "OTHER", amount: "", spentAt: localDateTimeValue(), description: "" };
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatCurrency(value: string | number): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatQuantity(value: string | number): string {
  const quantity = Number(value);
  return Number.isFinite(quantity)
    ? quantity.toLocaleString("id-ID", { maximumFractionDigits: 3 })
    : "—";
}

function activityTypeLabel(value: string): string {
  return ACTIVITY_TYPES.find((type) => type.value === value)?.label ?? value;
}

// Activity type is intentionally not shown in the reference form. Infer a
// useful category from the action name so FR-4 can still group the record.
function inferActivityType(title: string): string {
  const value = title.toLocaleLowerCase("id-ID");
  if (/tindak lanjut|follow.?up/.test(value)) return "FOLLOW_UP";
  if (/pakan|pelet|feeding/.test(value)) return "FEEDING";
  if (/ganti air|pergantian air|penggantian air/.test(value)) return "WATER_CHANGE";
  if (/tambah air|penambahan air/.test(value)) return "WATER_ADDITION";
  if (/aerator|aerasi/.test(value)) return "AERATOR_USE";
  if (/bersih|pembersihan|siphon/.test(value)) return "POND_CLEANING";
  if (/probiotik|obat ikan/.test(value)) return "PROBIOTIC_TREATMENT";
  if (/pemeriksaan kualitas|cek kualitas|periksa kualitas|ph|tds|suhu/.test(value)) return "WATER_QUALITY_CHECK";
  return "OTHER";
}

function statusLabel(value: string): string {
  return ACTIVITY_STATUSES.find((status) => status.value === value)?.label ?? value;
}

function statusClass(value: string): string {
  if (value === "COMPLETED") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (value === "IN_PROGRESS") {
    return "border-blue-200 bg-blue-50 text-blue-700";
  }
  return "border-slate-200 bg-slate-100 text-slate-600";
}

function reminderTypeLabel(value: string, parameter?: string | null): string {
  // Event pembacaan pH/suhu/TDS tersimpan sebagai DEVICE_METRIC di schema
  // baru, tetapi tetap ditampilkan sebagai pemicu kualitas air.
  if (parameter) return "Kualitas Air";
  const labels: Record<string, string> = {
    WATER_QUALITY: "Kualitas Air",
    DEVICE_METRIC: "Telemetri Perangkat",
    MAINTENANCE_SCHEDULE: "Jadwal Pemeliharaan",
    INVENTORY_LOW: "Stok Minimum",
  };
  return labels[value] ?? value;
}

function staffName(row: ActivityRow): string {
  return row.performedBy?.name ?? row.assignedTo?.name ?? row.responsibleDevice?.name ?? "Belum ditugaskan";
}

export default function ActivitiesWorkspace({
  ponds,
  users,
  devices,
  inventoryItems,
  initialPondId,
  initialReminder,
  currentUserId,
  initialActivityId,
  initialInventoryItemId,
  initialInventoryDirection,
  returnTo,
  view = "list",
}: Props) {
  const router = useRouter();
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [availableItems, setAvailableItems] = useState(inventoryItems);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [pondFilter, setPondFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [staffFilter, setStaffFilter] = useState("");
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(view === "form" || Boolean(initialReminder));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<ActivityRow | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<ActivityRow | null>(null);
  const [form, setForm] = useState<ActivityForm>(() => ({
    ...createEmptyForm(initialPondId, initialReminder),
    responsibleTarget: reminderResponsibleTarget(initialReminder, currentUserId),
    performedById: currentUserId,
  }));
  const [movements, setMovements] = useState<MovementRow[]>(() => {
    if (initialReminder?.inventoryActions?.length) {
      return initialReminder.inventoryActions.map((action) => newMovement(action.direction, action.itemId, action.quantity, action.note));
    }
    if (initialReminder?.triggerType === "INVENTORY_LOW" && initialReminder.triggerItemId) {
      return [newMovement("IN", initialReminder.triggerItemId, "", "Pengisian ulang setelah peringatan stok minimum")];
    }
    if (initialInventoryItemId) {
      const direction = initialInventoryDirection ?? "IN";
      return [
        newMovement(
          direction,
          initialInventoryItemId,
          "",
          direction === "IN"
            ? "Pemasukan barang melalui halaman persediaan"
            : "Pengeluaran barang melalui halaman persediaan"
        ),
      ];
    }
    return [];
  });
  const [expenseRows, setExpenseRows] = useState<ExpenseDraft[]>([]);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/activities", {
        cache: "no-store",
        signal,
      });
      const json = (await response.json()) as ApiResponse<ActivityRow[]>;
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal memuat aktivitas.");
      }
      const nextRows = Array.isArray(json.data) ? json.data : [];
      setRows(nextRows);
      setSelectedDetail((current) =>
        current ? nextRows.find((row) => row.id === current.id) ?? current : null,
      );
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") return;
      showError(
        cause instanceof Error ? cause.message : "Gagal memuat aktivitas.",
        "Gagal Memuat Aktivitas",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  const refreshInventory = useCallback(async () => {
    try {
      const response = await fetch("/api/inventory?status=ALL", { cache: "no-store" });
      const json = (await response.json()) as ApiResponse<InventoryOption[]>;
      if (response.ok && json.success && Array.isArray(json.data)) {
        setAvailableItems(json.data.map((item) => ({
          ...item,
          currentStock: String(item.currentStock),
          minimumStock: String(item.minimumStock),
        })));
      }
    } catch {
      // Stock validation remains authoritative on the API if refreshing the options fails.
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        return load(controller.signal);
      }
    });
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (showForm || editingId) return;

    let active = true;
    let inFlight = false;
    let activeController: AbortController | null = null;

    const refreshVisibleActivities = () => {
      if (!active || document.hidden || inFlight) return;
      inFlight = true;
      const controller = new AbortController();
      activeController = controller;
      void load(controller.signal).finally(() => {
        if (activeController === controller) activeController = null;
        inFlight = false;
      });
    };

    window.addEventListener("focus", refreshVisibleActivities);
    document.addEventListener("visibilitychange", refreshVisibleActivities);
    const intervalId = window.setInterval(refreshVisibleActivities, 30_000);

    return () => {
      active = false;
      activeController?.abort();
      window.removeEventListener("focus", refreshVisibleActivities);
      document.removeEventListener("visibilitychange", refreshVisibleActivities);
      window.clearInterval(intervalId);
    };
  }, [editingId, load, showForm]);

  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("id-ID");
    return rows.filter((row) => {
      const matchesSearch =
        !normalizedSearch ||
        [
          row.title,
          row.pond?.name ?? "",
          activityTypeLabel(row.activityType),
          row.reminderEvent?.reason ?? "",
          staffName(row),
        ]
          .join(" ")
          .toLocaleLowerCase("id-ID")
          .includes(normalizedSearch);
      const matchesPond = !pondFilter || row.pondId === pondFilter;
      const matchesStatus = !statusFilter || row.status === statusFilter;
      const matchesStaff =
        !staffFilter ||
        row.assignedToId === staffFilter ||
        row.performedById === staffFilter ||
        (staffFilter.startsWith("DEVICE:") && row.responsibleDeviceId === staffFilter.slice(7));
      return matchesSearch && matchesPond && matchesStatus && matchesStaff;
    });
  }, [rows, search, pondFilter, statusFilter, staffFilter]);

  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const visibleRows = filteredRows.slice(
    (Math.min(page, pageCount) - 1) * pageSize,
    Math.min(page, pageCount) * pageSize,
  );

  function updateForm<K extends keyof ActivityForm>(
    key: K,
    value: ActivityForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function showError(message: string, title = "Terjadi Kesalahan") {
    if (!message) return;
    notifyApp({ type: "error", title, message });
  }

  function closeForm() {
    if (view === "form") {
      const destination = returnTo === "/operations"
        ? "/operations"
        : initialPondId
          ? `/activities?pondId=${encodeURIComponent(initialPondId)}`
          : "/activities";
      router.push(destination);
      return;
    }

    setShowForm(false);
    setEditingId(null);
    setEditingRow(null);
    setForm({
      ...createEmptyForm(initialPondId, initialReminder),
      responsibleTarget: reminderResponsibleTarget(initialReminder, currentUserId),
      performedById: currentUserId,
    });
    setMovements([]);
    setExpenseRows([]);
  }

  function startCreate() {
    if (view === "list") {
      const query = new URLSearchParams();
      if (initialPondId) query.set("pondId", initialPondId);
      const queryString = query.toString();
      router.push(queryString ? `/activities/new?${queryString}` : "/activities/new");
      return;
    }

    setSelectedDetail(null);
    setEditingId(null);
    setEditingRow(null);
    setForm({
      ...createEmptyForm(initialPondId, initialReminder),
      responsibleTarget: reminderResponsibleTarget(initialReminder, currentUserId),
      performedById: currentUserId,
    });
    // The reference UI starts with two editable inventory rows.
    setMovements([newMovement(), newMovement()]);
    setExpenseRows([]);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startEdit(row: ActivityRow) {
    if (row.source === "AUTOMATIC" || row.feederExecution) {
      showError(
        "Aktivitas yang berasal dari eksekusi otomatis tidak dapat diedit dari formulir manual.",
        "Aktivitas Tidak Dapat Diedit",
      );
      return;
    }
    setSelectedDetail(null);
    setEditingId(row.id);
    setEditingRow(row);
    const localStart = toLocalDateTime(row.activityAt);
    const target = row.responsibleDeviceId
      ? `DEVICE:${row.responsibleDeviceId}`
      : row.status === "TODO"
        ? row.assignedToId ? `USER:${row.assignedToId}` : ""
        : row.performedById ? `USER:${row.performedById}` : "";
    setForm({
      title: row.title,
      pondId: row.pondId,
      activityType: row.activityType,
      activityDate: localStart.split("T")[0] ?? "",
      startTime: localStart.split("T")[1] ?? "",
      completedAt: toLocalDateTime(row.completedAt),
      status: row.status as ActivityForm["status"],
      instruction: row.instruction ?? "",
      responsibleTarget: target,
      description: row.description ?? "",
      assignedToId: row.assignedToId ?? "",
      performedById: row.performedById ?? "",
      responsibleDeviceId: row.responsibleDeviceId ?? "",
      performedAt: toLocalDateTime(row.performedAt),
      actionTaken: row.actionTaken ?? "",
      result: row.result ?? "",
    });
    // Existing ledger rows are immutable; only new movements can be appended.
    setMovements([]);
    setExpenseRows((row.expenses ?? []).map((expense) => ({
      id: crypto.randomUUID(),
      category: expense.category,
      amount: String(expense.amount),
      spentAt: toLocalDateTime(expense.spentAt),
      description: expense.description ?? "",
    })));
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  useEffect(() => {
    if (!initialActivityId) return;
    let active = true;
    (async () => {
      try {
        const response = await fetch(`/api/activities/${encodeURIComponent(initialActivityId)}`, { cache: "no-store" });
        const json = await response.json() as ApiResponse<ActivityRow>;
        if (!response.ok || !json.success || !json.data) throw new Error(json.message || "Aktivitas tidak ditemukan.");
        if (!active) return;
        const row = json.data;
        if (row.source === "AUTOMATIC" || row.feederExecution) {
          setSelectedDetail(row);
          setShowForm(false);
          return;
        }
        setEditingId(row.id);
        setEditingRow(row);
        const localStart = toLocalDateTime(row.activityAt);
        const target = row.responsibleDeviceId
          ? `DEVICE:${row.responsibleDeviceId}`
          : row.status === "TODO"
            ? row.assignedToId ? `USER:${row.assignedToId}` : ""
            : row.performedById ? `USER:${row.performedById}` : "";
        setForm({
          title: row.title,
          pondId: row.pondId,
          activityType: row.activityType,
          activityDate: localStart.split("T")[0] ?? "",
          startTime: localStart.split("T")[1] ?? "",
          completedAt: toLocalDateTime(row.completedAt),
          status: row.status as ActivityForm["status"],
          instruction: row.instruction ?? "",
          responsibleTarget: target,
          description: row.description ?? "",
          assignedToId: row.assignedToId ?? "",
          performedById: row.performedById ?? "",
          responsibleDeviceId: row.responsibleDeviceId ?? "",
          performedAt: toLocalDateTime(row.performedAt),
          actionTaken: row.actionTaken ?? "",
          result: row.result ?? "",
        });
        setExpenseRows((row.expenses ?? []).map((expense) => ({
          id: crypto.randomUUID(), category: expense.category, amount: String(expense.amount),
          spentAt: toLocalDateTime(expense.spentAt), description: expense.description ?? "",
        })));
        setMovements([]);
        setShowForm(true);
      } catch (cause) {
        if (active) {
          showError(
            cause instanceof Error ? cause.message : "Gagal membuka detail aktivitas.",
            "Gagal Membuka Aktivitas",
          );
        }
      }
    })();
    return () => { active = false; };
  }, [initialActivityId]);

  async function saveActivity(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const activityAt = toIso(`${form.activityDate}T${form.startTime}`);
    const [targetType, targetId] = form.responsibleTarget.split(":");
    const isDeviceTarget = targetType === "DEVICE" && Boolean(targetId);
    const isUserTarget = targetType === "USER" && Boolean(targetId);
    const status = form.status;

    if (!form.title.trim() || !form.pondId || !form.activityDate || !form.startTime || !activityAt) {
      showError("Nama tindakan, kolam, tanggal pelaksanaan, dan waktu mulai wajib diisi.", "Data Aktivitas Belum Lengkap");
      return;
    }
    if (!form.instruction.trim()) {
      showError("Arahan tindakan / instruksi SOP wajib diisi.", "Instruksi SOP Belum Diisi");
      return;
    }
    if (!isDeviceTarget && !isUserTarget) {
      showError("Pilih petugas pelaksana lapangan atau alat yang digunakan.", "Pelaksana Belum Dipilih");
      return;
    }
    const completedAt = status === "COMPLETED" ? toIso(form.completedAt) : null;
    if (status === "COMPLETED" && !completedAt) {
      showError("Waktu selesai harus tersedia untuk aktivitas berstatus Selesai.", "Waktu Selesai Belum Diisi");
      return;
    }
    if (completedAt && activityAt && new Date(completedAt) < new Date(activityAt)) {
      showError("Waktu selesai tidak boleh lebih awal daripada waktu mulai.", "Waktu Tidak Valid");
      return;
    }

    const movementRows = status !== "COMPLETED" ? [] : movements.filter((movement) =>
      movement.itemId !== "" || movement.quantity.trim() !== "" || movement.file !== null,
    );
    const activeExpenses = status === "TODO" ? [] : expenseRows.filter((expense) => expense.amount.trim() !== "" || expense.description.trim() !== "");
    for (const expense of activeExpenses) {
      if (!Number.isFinite(Number(expense.amount)) || Number(expense.amount) <= 0 || !toIso(expense.spentAt)) {
        showError("Setiap pengeluaran harus memiliki kategori, nominal lebih dari nol, dan waktu pengeluaran yang valid.", "Data Pengeluaran Tidak Valid");
        return;
      }
    }
    const newMovementRows = movementRows.filter((movement) => !movement.savedMovementId);
    for (const movement of movementRows) {
      const quantity = Number(movement.quantity);
      if (!movement.itemId || !Number.isFinite(quantity) || quantity <= 0) {
        showError("Lengkapi nama barang dan jumlah dengan nilai lebih dari 0.", "Mutasi Persediaan Belum Lengkap");
        return;
      }
      if (movement.file && movement.file.size > 5 * 1024 * 1024) {
        showError(`Lampiran ${movement.file.name} melebihi batas 5 MB.`, "Ukuran Lampiran Terlalu Besar");
        return;
      }
    }

    const payload = {
      title: form.title.trim(),
      pondId: form.pondId,
      activityType: editingId && editingRow
        ? editingRow.activityType
        : initialReminder && !editingId
          ? form.activityType
          : inferActivityType(form.title),
      activityAt,
      status,
      reminderEventId: editingId ? undefined : initialReminder?.id ?? null,
      instruction: form.instruction.trim(),
      description: form.description.trim(),
      assignedToId: status === "TODO" && isUserTarget ? targetId : null,
      performedById: status !== "TODO" && isUserTarget ? targetId : null,
      responsibleDeviceId: isDeviceTarget ? targetId : null,
      performedAt: status === "TODO" ? null : activityAt,
      completedAt,
      actionTaken: form.actionTaken.trim() || null,
      result: form.result.trim() || null,
      expenses: activeExpenses.map((expense) => ({
        category: expense.category,
        amount: Number(expense.amount),
        spentAt: toIso(expense.spentAt),
        description: expense.description.trim() || null,
      })),
      inventoryMovements: newMovementRows.map((movement) => ({
        clientKey: movement.id,
        itemId: movement.itemId,
        direction: movement.direction,
        quantity: Number(movement.quantity),
        note: movement.note.trim(),
      })),
    };

    setSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/activities/${editingId}` : "/api/activities",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = (await response.json()) as ApiResponse<ActivityRow>;
      if (!response.ok || !json.success || !json.data) {
        throw new Error(json.message || "Gagal menyimpan aktivitas.");
      }

      const savedActivity = json.data;
      const failedUploads: MovementRow[] = [];
      for (const movement of movementRows) {
        if (!movement.file) continue;
        const movementId = movement.savedMovementId ?? json.movementIdByClientKey?.[movement.id];
        if (!movementId) {
          failedUploads.push(movement);
          continue;
        }
        const formData = new FormData();
        formData.append("file", movement.file);
        formData.append("inventoryMovementId", movementId);
        try {
          const uploadResponse = await fetch(`/api/activities/${savedActivity.id}/attachments`, {
            method: "POST",
            body: formData,
          });
          const uploadJson = await uploadResponse.json() as ApiResponse<unknown>;
          if (!uploadResponse.ok || !uploadJson.success) {
            failedUploads.push({ ...movement, savedMovementId: movementId });
          }
        } catch {
          failedUploads.push({ ...movement, savedMovementId: movementId });
        }
      }

      await Promise.all([load(), refreshInventory()]);
      if (failedUploads.length) {
        setEditingId(savedActivity.id);
        setEditingRow(savedActivity);
        setMovements(failedUploads);
        setShowForm(true);
        notifyApp({
          type: "error",
          title: "Sebagian Lampiran Belum Terunggah",
          message: "Catatan aktivitas sudah tersimpan, tetapi ada lampiran yang belum berhasil diunggah. Periksa kembali lampiran lalu tekan Simpan Catatan Aktivitas untuk mencoba lagi.",
        });
      } else {
        closeForm();
        setExpenseRows([]);
        const successMessage = status === "TODO" ? "Arahan aktivitas berhasil disimpan." : "Catatan aktivitas berhasil disimpan.";
        notifyApp({
          type: "success",
          title: status === "TODO" ? "Arahan aktivitas tersimpan" : "Aktivitas berhasil disimpan",
          message: successMessage,
        });
      }
    } catch (cause) {
      showError(
        cause instanceof Error ? cause.message : "Gagal menyimpan aktivitas.",
        "Gagal Menyimpan Aktivitas",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {view === "list" && (
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Pencatatan Operasional Kolam
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Catat tindakan operasional tambak, petugas atau alat pelaksana, serta pemakaian dan pemasukan barang.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={15} /> Refresh
          </button>
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus size={16} /> Buat Aktivitas
          </button>
        </div>
      </section>
      )}

      {showForm && (
        <form
          onSubmit={(event) => void saveActivity(event)}
          noValidate
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-semibold text-slate-900">
                {editingId ? "Perbarui Catatan Aktivitas" : "Buat Catatan Aktivitas"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">Lengkapi data tindakan dan mutasi barang operasional.</p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Tutup formulir"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={18} />
            </button>
          </div>

          {initialReminder && !editingId && <ReminderCard reminder={initialReminder} />}

          <section className="space-y-4">
            <SectionHeading number="1" title="Data Utama Aktivitas Tambak" />
            <div className="grid grid-cols-1 gap-x-3 gap-y-4 md:grid-cols-3">
              <Field label="Nama Tindakan" required className="md:col-span-3">
                <input
                  value={form.title}
                  onChange={(event) => updateForm("title", event.target.value)}
                  maxLength={150}
                  placeholder="Masukkan nama tindakan"
                  className={inputClass}
                />
              </Field>

              <Field label="Pilih Kolam Sasaran" required className="md:col-span-3">
                <select
                  value={form.pondId}
                  onChange={(event) => {
                    const nextPondId = event.target.value;
                    updateForm("pondId", nextPondId);
                    if (form.responsibleTarget.startsWith("DEVICE:") && !devices.some((device) => device.id === form.responsibleTarget.slice(7) && device.pondId === nextPondId)) {
                      updateForm("responsibleTarget", "");
                    }
                  }}
                  className={inputClass}
                  required
                >
                  <option value="">Pilih kolam</option>
                  {form.pondId && !ponds.some((pond) => pond.id === form.pondId) && (
                    <option value={form.pondId}>
                      {initialReminder?.pondName ?? "Kolam dari pengingat"}
                    </option>
                  )}
                  {ponds.map((pond) => <option key={pond.id} value={pond.id}>{pond.name}</option>)}
                </select>
              </Field>

              <Field label="Tanggal Pelaksanaan" required>
                <div className="relative">
                  <CalendarDays size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="date"
                    value={form.activityDate}
                    onChange={(event) => updateForm("activityDate", event.target.value)}
                    className={`${inputClass} pl-9`}
                    required
                  />
                </div>
              </Field>
              <Field label="Waktu / Jam Mulai" required>
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(event) => updateForm("startTime", event.target.value)}
                  className={inputClass}
                  required
                />
              </Field>
              <Field label="Selesai Dilakukan Pada">
                <div className="relative">
                  <Check size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600" />
                  <input
                    type="datetime-local"
                    value={form.completedAt}
                    onChange={(event) => updateForm("completedAt", event.target.value)}
                    disabled={form.status !== "COMPLETED"}
                    className={`${inputClass} bg-slate-50 pl-9 disabled:text-slate-400`}
                  />
                </div>
              </Field>

              <Field label="Arahan Tindakan / Instruksi SOP" required className="md:col-span-3">
                <textarea
                  value={form.instruction}
                  onChange={(event) => updateForm("instruction", event.target.value)}
                  rows={3}
                  placeholder="Tuliskan arahan tindakan atau instruksi SOP yang harus dilakukan..."
                  className={inputClass}
                  required
                />
              </Field>

              <Field label="Petugas Pelaksana Lapangan / Alat" required className="md:col-span-3">
                <select
                  value={form.responsibleTarget}
                  onChange={(event) => updateForm("responsibleTarget", event.target.value)}
                  className={inputClass}
                  required
                >
                  <option value="">Pilih petugas atau alat</option>
                  <optgroup label="Petugas Lapangan">
                    {users.map((user) => <option key={user.id} value={`USER:${user.id}`}>{user.name}</option>)}
                  </optgroup>
                  <optgroup label="Perangkat / Alat pada Kolam Ini">
                    {initialReminder?.feederDeviceId &&
                      !devices.some((device) => device.id === initialReminder.feederDeviceId) && (
                        <option value={`DEVICE:${initialReminder.feederDeviceId}`}>
                          {initialReminder.feederDeviceName ?? "Auto-Feeder dari pengingat"} · dari pengingat
                        </option>
                      )}
                    {devices.filter((device) => device.pondId === form.pondId).map((device) => (
                      <option key={device.id} value={`DEVICE:${device.id}`}>
                        {device.name} · {device.type === "FEEDER" ? "Auto-Feeder" : "Perangkat"}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {form.pondId && devices.every((device) => device.pondId !== form.pondId) && (
                  <span className="block text-xs text-slate-500">Belum ada perangkat aktif yang terhubung dengan kolam ini. Pilih petugas lapangan.</span>
                )}
              </Field>

              <div className="space-y-2 md:col-span-3">
                <span className="block text-sm font-medium text-slate-700">Status Penanganan Lapangan Saat Ini <span className="text-red-500">*</span></span>
                <div className="grid max-w-[720px] grid-cols-1 gap-2 sm:grid-cols-3">
                  {ACTIVITY_STATUSES.map((statusOption) => {
                    const selected = form.status === statusOption.value;
                    const selectedClass = statusOption.value === "COMPLETED"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                      : statusOption.value === "IN_PROGRESS"
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-slate-500 bg-slate-100 text-slate-700";
                    const selectedDotClass = statusOption.value === "COMPLETED"
                      ? "border-emerald-600 bg-emerald-600 ring-2 ring-emerald-100"
                      : statusOption.value === "IN_PROGRESS"
                        ? "border-blue-600 bg-blue-600 ring-2 ring-blue-100"
                        : "border-slate-600 bg-slate-600 ring-2 ring-slate-200";
                    return (
                      <button key={statusOption.value} type="button" onClick={() => setForm((current) => ({
                        ...current,
                        status: statusOption.value,
                        completedAt: current.completedAt || localDateTimeValue(),
                      }))} className={`flex h-10 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition ${selected ? selectedClass : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
                        <span className={`size-3 rounded-full border-2 ${selected ? selectedDotClass : "border-slate-400"}`} />
                        {statusOption.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3 border-t border-slate-100 pt-5">
            <SectionHeading number="2" title="Pengeluaran Biaya Operasional" />
            <p className="text-xs text-slate-500">Bagian ini untuk pengeluaran uang. Pemasukan/pengeluaran barang dicatat terpisah pada mutasi persediaan di bawah.</p>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-[#f7f6f5] p-3 sm:p-4">
              {expenseRows.map((expense) => (
                <div key={expense.id} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-[1fr_0.8fr_1fr_1.2fr_auto] md:items-end">
                  <Field label="Kategori Pengeluaran">
                    <select value={expense.category} disabled={form.status === "TODO"} onChange={(event) => setExpenseRows((current) => current.map((row) => row.id === expense.id ? { ...row, category: event.target.value } : row))} className={inputClass}>
                      {EXPENSE_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Nominal (Rp)">
                    <input type="number" min="0.01" step="0.01" value={expense.amount} disabled={form.status === "TODO"} onChange={(event) => setExpenseRows((current) => current.map((row) => row.id === expense.id ? { ...row, amount: event.target.value } : row))} className={inputClass} placeholder="0" />
                  </Field>
                  <Field label="Waktu Pengeluaran">
                    <input type="datetime-local" value={expense.spentAt} disabled={form.status === "TODO"} onChange={(event) => setExpenseRows((current) => current.map((row) => row.id === expense.id ? { ...row, spentAt: event.target.value } : row))} className={inputClass} />
                  </Field>
                  <Field label="Keterangan">
                    <input value={expense.description} disabled={form.status === "TODO"} onChange={(event) => setExpenseRows((current) => current.map((row) => row.id === expense.id ? { ...row, description: event.target.value } : row))} className={inputClass} placeholder="Keterangan pengeluaran" />
                  </Field>
                  <button type="button" disabled={form.status === "TODO"} onClick={() => setExpenseRows((current) => current.filter((row) => row.id !== expense.id))} className="mb-1 rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30" aria-label="Hapus pengeluaran"><Trash2 size={15} /></button>
                </div>
              ))}
              <button type="button" disabled={form.status === "TODO"} onClick={() => setExpenseRows((current) => [...current, newExpense()])} className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-blue-700 disabled:opacity-40"><Plus size={13} /> Tambah Pengeluaran</button>
              {form.status === "TODO" && <p className="text-xs text-slate-500">Pilih status Sedang Dilakukan atau Selesai untuk mencatat biaya.</p>}
            </div>
          </section>

          <section className="space-y-3 border-t border-slate-100 pt-5">
            <SectionHeading number="3" title="Pengeluaran & Pemasukan Barang Operasional" />
            {editingId && (editingRow?.inventoryMovements?.length ?? 0) > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-slate-500">Mutasi yang sudah tersimpan ditampilkan sebagai riwayat dan tidak mengubah saldo stok saat formulir diperbarui.</p>
                {editingRow?.inventoryMovements?.map((movement) => (
                  <div key={movement.id} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm sm:grid-cols-[1fr_auto_auto] sm:items-center">
                    <div>
                      <p className="font-medium text-slate-800">{movement.item?.name ?? "Barang"}</p>
                      <p className="text-xs text-slate-500">{movement.direction === "OUT" ? "Pengeluaran (Pemakaian)" : "Pemasukan (Penambahan)"}</p>
                      {(movement.attachments ?? []).map((attachment) => (
                        <a key={attachment.id} href={`/api/activities/${editingId}/attachments/${attachment.id}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex text-xs text-blue-700 hover:underline">{attachment.originalFileName}</a>
                      ))}
                    </div>
                    <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">{movement.unitSnapshot}</span>
                    <span className="font-semibold text-slate-800">{formatQuantity(movement.quantity)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-slate-200 bg-[#f7f6f5] p-3 sm:p-4">
              {movements.map((movement) => {
                const item = availableItems.find((candidate) => candidate.id === movement.itemId);
                const disabled = form.status !== "COMPLETED";
                return (
                  <div key={movement.id} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[1.15fr_1.15fr_0.42fr_0.45fr_1.1fr_24px] sm:items-end">
                    <Field label="Jenis Alokasi">
                      <select
                        value={movement.direction}
                        disabled={disabled}
                        onChange={(event) => setMovements((current) => current.map((row) => row.id === movement.id ? { ...row, direction: event.target.value as MovementRow["direction"] } : row))}
                        className={`${inputClass} h-[38px] px-2 text-xs`}
                      >
                        <option value="OUT">Pengeluaran (Pemakaian)</option>
                        <option value="IN">Pemasukan (Penambahan)</option>
                      </select>
                    </Field>
                    <Field label="Nama Barang">
                      <select
                        value={movement.itemId}
                        disabled={disabled}
                        onChange={(event) => setMovements((current) => current.map((row) => row.id === movement.id ? { ...row, itemId: event.target.value } : row))}
                        className={`${inputClass} h-[38px] px-2 text-xs`}
                      >
                        <option value="">Pilih barang</option>
                        {availableItems.map((inventoryItem) => (
                          <option key={inventoryItem.id} value={inventoryItem.id}>{inventoryItem.name}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Satuan">
                      <div className="flex h-[38px] items-center">
                        <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">{item?.unit ?? "—"}</span>
                      </div>
                    </Field>
                    <Field label="Jumlah">
                      <input
                        type="number"
                        min="0.001"
                        step="0.001"
                        value={movement.quantity}
                        disabled={disabled}
                        onChange={(event) => setMovements((current) => current.map((row) => row.id === movement.id ? { ...row, quantity: event.target.value } : row))}
                        className={`${inputClass} h-[38px] px-2 text-center text-xs`}
                        placeholder="0"
                      />
                    </Field>
                    <Field label="Bukti / Lampiran">
                      <label className={`flex h-[38px] cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed px-2 text-xs ${disabled ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400" : "border-blue-200 bg-white text-blue-700 hover:bg-blue-50"}`}>
                        {movement.file ? <><Check size={13} className="shrink-0 text-emerald-600" /><span className="truncate text-slate-600">{movement.file.name}</span></> : <><Upload size={13} /><span>Unggah Bukti / Struk</span></>}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,application/pdf,.pdf"
                          disabled={disabled}
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0] ?? null;
                            if (file && file.size > 5 * 1024 * 1024) {
                              showError("Ukuran lampiran maksimal 5 MB.", "Ukuran Lampiran Terlalu Besar");
                              event.target.value = "";
                              return;
                            }
                            if (file && !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type)) {
                              showError("Format lampiran harus JPG, PNG, WEBP, atau PDF.", "Format Lampiran Tidak Didukung");
                              event.target.value = "";
                              return;
                            }
                            setMovements((current) => current.map((row) => row.id === movement.id ? { ...row, file } : row));
                                                  }}
                        />
                      </label>
                    </Field>
                    <button
                      type="button"
                      onClick={() => setMovements((current) => current.filter((row) => row.id !== movement.id))}
                      disabled={disabled}
                      aria-label="Hapus baris barang"
                      className="mb-2 flex size-6 items-center justify-center text-slate-400 hover:text-red-600 disabled:opacity-40"
                    >
                      <Trash2 size={15} />
                    </button>
                    {item && movement.direction === "OUT" && (
                      <p className="text-[11px] text-slate-500 sm:col-span-2">Stok tersedia: {formatQuantity(item.currentStock)} {item.unit}</p>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => setMovements((current) => [...current, newMovement()])}
                disabled={form.status !== "COMPLETED"}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus size={13} /> Tambah Barang
              </button>
              {form.status !== "COMPLETED" && <p className="text-xs text-slate-500">Pencatatan barang dan perubahan stok diaktifkan setelah status aktivitas menjadi Selesai.</p>}
              <p className="text-xs text-slate-500">Satuan mengikuti data barang. Stok akan diperbarui saat catatan berhasil disimpan.</p>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button type="button" onClick={closeForm} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
              <ArrowLeft size={15} /> Batal
            </button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              <Save size={15} /> {saving ? "Menyimpan..." : "Simpan Catatan Aktivitas"}
            </button>
          </div>
        </form>
      )}

      {view === "list" && (
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div>
            <h2 className="font-semibold text-slate-900">Daftar Aktivitas Operasional</h2>
            <p className="mt-1 text-xs text-slate-500">{filteredRows.length} catatan sesuai filter</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="relative block">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                placeholder="Cari aktivitas, kolam, petugas..."
                className="w-64 max-w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-400"
              />
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5">
              <Filter size={14} className="text-slate-400" />
              <select value={pondFilter} onChange={(event) => { setPondFilter(event.target.value); setPage(1); }} className="bg-transparent py-2 text-sm text-slate-700 outline-none">
                <option value="">Semua Kolam</option>
                {ponds.map((pond) => <option key={pond.id} value={pond.id}>{pond.name}</option>)}
              </select>
            </label>
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-400">
              <option value="">Semua Status</option>
              {ACTIVITY_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
            </select>
            <select value={staffFilter} onChange={(event) => { setStaffFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-400">
              <option value="">Semua Petugas</option>
              <optgroup label="Pengelola">
                {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
              </optgroup>
              <optgroup label="Perangkat / Alat">
                {devices.map((device) => <option key={device.id} value={`DEVICE:${device.id}`}>{device.name}</option>)}
              </optgroup>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Kolam</th>
                <th className="px-4 py-3 font-semibold">Aktivitas</th>
                <th className="px-4 py-3 font-semibold">Waktu</th>
                <th className="px-4 py-3 font-semibold">Pengingat</th>
                <th className="px-4 py-3 font-semibold">Petugas</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="p-10 text-center text-slate-500">Memuat aktivitas...</td></tr>
              ) : visibleRows.length === 0 ? (
                <tr><td colSpan={7} className="p-10 text-center text-slate-500">Belum ada catatan aktivitas yang sesuai.</td></tr>
              ) : visibleRows.map((row) => (
                <tr key={row.id} className="align-top hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">{row.pond?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{row.title}</div>
                    {row.activityType !== "OTHER" && <div className="mt-1 text-xs text-slate-500">{activityTypeLabel(row.activityType)}</div>}
                    {row.source === "AUTOMATIC" && <span className="mt-1 inline-flex rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700">Otomatis</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDateTime(row.activityAt)}</td>
                  <td className="max-w-[190px] px-4 py-3 text-slate-600">
                    {row.reminderEvent ? (
                      <span title={row.reminderEvent.reason} className="line-clamp-2 text-xs">{reminderTypeLabel(row.reminderEvent.triggerType, row.reminderEvent.parameter)}</span>
                    ) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{staffName(row)}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusClass(row.status)}`}>
                      {statusLabel(row.status)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => setSelectedDetail(row)} className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50">
                        <Eye size={13} /> Lihat Detail
                      </button>
                      {row.source !== "AUTOMATIC" && !row.feederExecution && (
                        <button type="button" onClick={() => startEdit(row)} aria-label={`Edit ${row.title}`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700">
                          <Pencil size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>Menampilkan {filteredRows.length === 0 ? 0 : (Math.min(page, pageCount) - 1) * pageSize + 1}–{Math.min(page, pageCount) * pageSize} dari {filteredRows.length} aktivitas</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-md border border-slate-200 p-1.5 disabled:opacity-40"><ChevronLeft size={15} /></button>
            <span>Halaman {Math.min(page, pageCount)} dari {pageCount}</span>
            <button type="button" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} className="rounded-md border border-slate-200 p-1.5 disabled:opacity-40"><ChevronRight size={15} /></button>
          </div>
        </div>
      </section>
      )}

      {selectedDetail && (
        <ActivityDetail
          activity={selectedDetail}
          onClose={() => setSelectedDetail(null)}
          onEdit={() => startEdit(selectedDetail)}
        />
      )}
    </div>
  );
}

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function Field({
  label,
  required,
  className = "",
  children,
}: {
  label: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`block min-w-0 space-y-1.5 ${className}`}>
      <span className="block text-sm font-medium text-slate-700">
        {label}{required ? <span className="text-red-500"> *</span> : null}
      </span>
      {children}
    </label>
  );
}

function SectionHeading({ number, title }: { number: string; title: string }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
      <span className="flex size-6 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">{number}</span>
      {title}
    </h3>
  );
}

function ReminderCard({ reminder }: { reminder: ReminderContext }) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <CalendarDays size={16} /> Konteks Pengingat Terkait
      </div>
      <p className="mt-2 text-sm text-amber-900">{reminder.reason}</p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-amber-800">
        <span>Kolam: {reminder.pondName ?? "—"}</span>
        <span>Pemicu: {reminderTypeLabel(reminder.triggerType, reminder.parameter)}</span>
        <span>Waktu pemicu: {formatDateTime(reminder.occurredAt)}</span>
        {reminder.assignedToName && <span>Petugas: {reminder.assignedToName}</span>}
        {reminder.feederDeviceName && <span>Perangkat: {reminder.feederDeviceName}</span>}
      </div>
      {reminder.parameter && (
        <p className="mt-2 text-xs text-amber-800">
          {reminder.parameter}: {reminder.observedValue ?? "—"}; batas {reminder.minimumValue ?? "—"}–{reminder.maximumValue ?? "—"}
        </p>
      )}
      {reminder.maintenanceTask && <p className="mt-2 text-xs text-amber-800">{reminder.triggerType === "MAINTENANCE_SCHEDULE" ? "Jadwal" : "Tindakan yang disarankan"}: {reminder.maintenanceTask}</p>}
      {reminder.actionMode && <p className="mt-2 text-xs text-amber-800">Mode tindakan: {reminder.actionMode === "AUTOMATIC" ? "Auto-Feeder" : reminder.actionMode === "BOTH" ? "Manual dan otomatis" : "Manual"}</p>}
      {reminder.itemName && (
        <p className="mt-2 text-xs text-amber-800">
          Barang: {reminder.itemName}; stok saat pemicu {reminder.stockAtTrigger ?? "—"} {reminder.unitAtTrigger ?? ""}; minimum {reminder.minimumStockAtTrigger ?? "—"}
        </p>
      )}
    </div>
  );
}

function ActivityDetail({
  activity,
  onClose,
  onEdit,
}: {
  activity: ActivityRow;
  onClose: () => void;
  onEdit: () => void;
}) {
  const expenseTotal = (activity.expenses ?? []).reduce(
    (total, expense) => total + Number(expense.amount),
    0,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="activity-detail-title">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-100 bg-white p-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Detail Aktivitas Operasional</p>
            <h2 id="activity-detail-title" className="mt-1 text-lg font-bold text-slate-900">{activity.title}</h2>
            <p className="mt-1 text-sm text-slate-500">{activity.pond?.name ?? "—"} · {activityTypeLabel(activity.activityType)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup detail" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </header>
        <div className="space-y-5 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusClass(activity.status)}`}>{statusLabel(activity.status)}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">Sumber: {activity.source === "AUTOMATIC" ? "Otomatis" : "Manual"}</span>
          </div>
          <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <DetailItem label="Waktu Aktivitas" value={formatDateTime(activity.activityAt)} />
            <DetailItem label="Petugas Ditugaskan" value={activity.assignedTo?.name ?? "—"} />
            <DetailItem label="Petugas / Alat Pelaksana" value={activity.performedBy?.name ?? activity.responsibleDevice?.name ?? "—"} />
            <DetailItem label="Waktu Mulai" value={formatDateTime(activity.performedAt)} />
            <DetailItem label="Waktu Selesai" value={formatDateTime(activity.completedAt)} />
            <DetailItem label="Dicatat Oleh" value={activity.createdBy?.name ?? "—"} />
          </div>
          <DetailText label="Arahan Tindakan / Instruksi SOP" value={activity.instruction} />
          <DetailText label="Keterangan Aktivitas" value={activity.description} />
          <DetailText label="Tindakan yang Dilakukan" value={activity.actionTaken} />
          <DetailText label="Hasil Tindakan" value={activity.result} />
          {activity.errorMessage && <DetailText label="Keterangan Error" value={activity.errorMessage} warning />}

          {activity.reminderEvent && (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h3 className="text-sm font-semibold text-amber-900">Konteks Pengingat</h3>
              <p className="text-sm text-amber-900">{activity.reminderEvent.reason}</p>
              <p className="text-xs text-amber-800">{reminderTypeLabel(activity.reminderEvent.triggerType, activity.reminderEvent.parameter)} · {formatDateTime(activity.reminderEvent.occurredAt)}</p>
              {activity.reminderEvent.parameter && <p className="text-xs text-amber-800">{activity.reminderEvent.parameter}: {activity.reminderEvent.observedValue ?? "—"}; batas {activity.reminderEvent.minimumValueSnapshot ?? "—"}–{activity.reminderEvent.maximumValueSnapshot ?? "—"}</p>}
              {activity.reminderEvent.maintenanceTaskSnapshot && <p className="text-xs text-amber-800">{activity.reminderEvent.triggerType === "MAINTENANCE_SCHEDULE" ? "Jadwal" : "Tindakan yang disarankan"}: {activity.reminderEvent.maintenanceTaskSnapshot}</p>}
              {activity.reminderEvent.triggerItemNameSnapshot && <p className="text-xs text-amber-800">Barang: {activity.reminderEvent.triggerItemNameSnapshot}; stok {activity.reminderEvent.inventoryStockSnapshot ?? "—"} {activity.reminderEvent.inventoryUnitSnapshot ?? ""}; minimum {activity.reminderEvent.inventoryMinimumSnapshot ?? "—"}</p>}
            </div>
          )}

          <section>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900"><Receipt size={16} /> Pengeluaran Operasional</div>
            {(activity.expenses ?? []).length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Tidak ada pengeluaran yang dicatat.</p> : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Kategori</th><th className="px-3 py-2">Nominal</th><th className="px-3 py-2">Waktu</th><th className="px-3 py-2">Keterangan</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{activity.expenses?.map((expense) => <tr key={expense.id}><td className="px-3 py-2">{EXPENSE_CATEGORIES.find((item) => item.value === expense.category)?.label ?? expense.category}</td><td className="whitespace-nowrap px-3 py-2">{formatCurrency(expense.amount)}</td><td className="whitespace-nowrap px-3 py-2">{formatDateTime(expense.spentAt)}</td><td className="px-3 py-2">{expense.description || "—"}</td></tr>)}</tbody>
                  <tfoot className="bg-slate-50"><tr><td className="px-3 py-2 font-semibold" colSpan={1}>Total</td><td className="px-3 py-2 font-semibold" colSpan={3}>{formatCurrency(expenseTotal)}</td></tr></tfoot>
                </table>
              </div>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900"><Package size={16} /> Mutasi Persediaan</div>
            {(activity.inventoryMovements ?? []).length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Tidak ada perubahan persediaan yang dicatat.</p> : (
              <div className="space-y-2">{activity.inventoryMovements?.map((movement) => (
                <div key={movement.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                  <div><p className="font-medium text-slate-800">{movement.item?.name ?? "Barang"}</p><p className="mt-0.5 text-xs text-slate-500">{movement.source === "FEEDER" ? "Otomatis · Feeder" : movement.source === "CORRECTION" ? "Koreksi" : "Manual"} · {formatDateTime(movement.occurredAt)}</p></div>
                  <div className="text-right"><p className={`inline-flex items-center gap-1 font-semibold ${movement.direction === "IN" ? "text-emerald-700" : "text-amber-700"}`}>{movement.direction === "IN" ? <ArrowDownToLine size={14} /> : <ArrowUpFromLine size={14} />}{movement.direction === "IN" ? "Masuk" : "Keluar"} · {formatQuantity(movement.quantity)} {movement.unitSnapshot}</p><p className="mt-0.5 text-xs text-slate-500">Saldo {formatQuantity(movement.balanceBefore ?? 0)} → {formatQuantity(movement.balanceAfter ?? 0)}</p></div>
                  {movement.note && <p className="w-full text-xs text-slate-500">{movement.note}</p>}
                  {(movement.attachments ?? []).map((attachment) => (
                    <a key={attachment.id} href={`/api/activities/${activity.id}/attachments/${attachment.id}`} target="_blank" rel="noreferrer" className="w-full text-xs text-blue-700 hover:underline">Bukti: {attachment.originalFileName}</a>
                  ))}
                </div>
              ))}</div>
            )}
          </section>

          {activity.feederExecution && (
            <section className="rounded-xl border border-violet-200 bg-violet-50 p-4">
              <h3 className="mb-2 text-sm font-semibold text-violet-900">Eksekusi Feeder</h3>
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <DetailItem label="Perangkat" value={`${activity.feederExecution.deviceNameSnapshot} (${activity.feederExecution.deviceCodeSnapshot})`} />
                <DetailItem label="Status Eksekusi" value={activity.feederExecution.status} />
                <DetailItem label="Perintah" value="Satu kali throw motor feeder" />
                <DetailItem label="Kode Error" value={activity.feederExecution.errorCode ?? "—"} />
              </div>
              {activity.feederExecution.errorMessage && <p className="mt-2 text-sm text-violet-900">{activity.feederExecution.errorMessage}</p>}
            </section>
          )}

          <section>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900"><ClipboardList size={16} /> Riwayat Status</div>
            {(activity.statusHistory ?? []).length === 0 ? <p className="text-sm text-slate-500">Belum ada histori perubahan status.</p> : (
              <ol className="space-y-2">{activity.statusHistory?.map((history) => (
                <li key={history.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm">
                  <div><p className="font-medium text-slate-800">{history.fromStatus ? `${statusLabel(history.fromStatus)} → ` : ""}{statusLabel(history.toStatus)}</p><p className="mt-0.5 text-xs text-slate-500">{history.note || "Perubahan status"} · {history.changedBy?.name ?? "Sistem"}</p></div>
                  <time className="text-xs text-slate-500">{formatDateTime(history.createdAt)}</time>
                </li>
              ))}</ol>
            )}
          </section>
        </div>
        <footer className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-100 bg-white p-4">
          {activity.source !== "AUTOMATIC" && !activity.feederExecution && <button type="button" onClick={onEdit} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"><Pencil size={14} /> Edit Tindak Lanjut</button>}
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Tutup</button>
        </footer>
      </section>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-sm font-medium text-slate-800">{value}</p></div>;
}

function DetailText({ label, value, warning = false }: { label: string; value: string | null | undefined; warning?: boolean }) {
  if (!value) return null;
  return <div className={`rounded-lg border p-3 ${warning ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-white"}`}><p className="text-xs font-semibold text-slate-500">{label}</p><p className={`mt-1 whitespace-pre-wrap text-sm ${warning ? "text-amber-900" : "text-slate-700"}`}>{value}</p></div>;
}
