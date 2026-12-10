"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { notifyApp } from "@/lib/app-toast";
import Select, { type StylesConfig } from "react-select";
import {
  ArrowLeft,
  Plus,
  Save,
  Trash2,
  Info,
  ListPlus,
  Package,
  CalendarClock,
  Wifi,
  WifiOff,
} from "lucide-react";

type PondOption = {
  id: string;
  name: string;
  phMinimum: string;
  phMaximum: string;
  temperatureMinimum: string;
  temperatureMaximum: string;
  tdsMinimum: string;
  tdsMaximum: string;
};

type UserOption = { id: string; name: string; email: string; role: string };

type DeviceOption = {
  id: string;
  name: string;
  deviceCode: string;
  type: "SENSOR" | "FEEDER";
  pondId: string;
  isActive: boolean;
  isOnline: boolean;
  pond: { name: string } | null;
};

type InventoryOption = {
  id: string;
  name: string;
  unit: string;
  currentStock: string;
  minimumStock: string;
};

type Props = {
  ponds: PondOption[];
  users: UserOption[];
  devices: DeviceOption[];
  inventoryItems: InventoryOption[];
  initialRule?: ReminderFormInitialRule;
};

type Operator =
  | "LT"
  | "LTE"
  | "GT"
  | "GTE"
  | "EQ"
  | "NEQ"
  | "BETWEEN"
  | "OUTSIDE_RANGE";

export type ReminderFormInitialRule = {
  id: string;
  name: string;
  pondId: string;
  instruction: string;
  assignedToId: string;
  actionMode: "MANUAL" | "AUTOMATIC" | "BOTH";
  feederDeviceId: string;
  plannedIterationCount: number;
  logicBetweenGroups: "AND" | "OR";
  conditionGroups: Array<{
    label: string | null;
    logicOperator: "AND" | "OR";
    conditions: Array<{
      source: "WATER_QUALITY" | "DEVICE_TELEMETRY";
      parameter: "PH" | "TEMPERATURE" | "TDS" | null;
      deviceId: string | null;
      metricKey: string;
      operator: Operator;
      value: string;
      upperValue: string | null;
    }>;
  }>;
  inventoryActions: Array<{
    direction: "IN" | "OUT";
    itemId: string;
    quantity: string;
  }>;
};

type IndicatorKey =
  | "PH"
  | "TEMPERATURE"
  | "TDS"
  | "TIME_OF_DAY"
  | "DAY_OF_WEEK"
  | "INVENTORY_STOCK"
  | `FEEDER_REMAINING:${string}`
  | `INVENTORY_STOCK:${string}`;

type ScheduleType = "INTERVAL_DAYS" | "WEEKLY" | "DAILY" | "MONTHLY";

type ConditionDraft = {
  id: string;
  indicator: IndicatorKey;
  deviceId: string;
  inventoryItemId: string;
  operator: Operator;
  value: string;
  upperValue: string;
  scheduleType?: ScheduleType;
};

type ConditionGroupDraft = {
  id: string;
  label: string;
  logicOperator: "AND" | "OR";
  conditions: ConditionDraft[];
};

type InventoryActionDraft = {
  id: string;
  direction: "IN" | "OUT";
  itemId: string;
  quantity: string;
};

type IndicatorOption = {
  value: IndicatorKey;
  label: string;
  unit: string;
  kind: "number" | "time" | "day";
  source: "WATER_QUALITY" | "DEVICE_TELEMETRY";
  parameter?: "PH" | "TEMPERATURE" | "TDS";
  deviceId?: string;
  metricKey: string;
  hint: string;
  safeMinimum?: string;
  safeMaximum?: string;
};

const inputClass =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 read-only:bg-slate-50 read-only:text-slate-600";
const labelClass = "mb-1.5 block text-[12px] font-bold text-slate-800";

const cardClass = "rounded-xl border border-slate-300 bg-[#f7f6f5] p-4 sm:p-5";

type DropdownOption = {
  value: string;
  label: string;
  isDisabled?: boolean;
};

type SmartDropdownProps = {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  ariaLabel?: string;
};

const dropdownStyles: StylesConfig<DropdownOption, false> = {
  control: (base, state) => ({
    ...base,
    minHeight: 40,
    borderRadius: 10,
    borderColor: state.isFocused ? "#3b82f6" : "#cbd5e1",
    boxShadow: state.isFocused ? "0 0 0 3px rgba(59, 130, 246, 0.12)" : "none",
    backgroundColor: state.isDisabled ? "#f1f5f9" : "#ffffff",
    fontSize: 13,
    cursor: state.isDisabled ? "not-allowed" : "pointer",
    transition: "border-color 150ms ease, box-shadow 150ms ease",
    "&:hover": {
      borderColor: state.isFocused ? "#3b82f6" : "#94a3b8",
    },
  }),
  valueContainer: (base) => ({
    ...base,
    padding: "2px 12px",
  }),
  input: (base) => ({
    ...base,
    margin: 0,
    padding: 0,
    color: "#1e293b",
  }),
  placeholder: (base) => ({
    ...base,
    color: "#94a3b8",
  }),
  singleValue: (base) => ({
    ...base,
    color: "#1e293b",
  }),
  indicatorsContainer: (base) => ({
    ...base,
    paddingRight: 5,
  }),
  indicatorSeparator: () => ({
    display: "none",
  }),
  dropdownIndicator: (base, state) => ({
    ...base,
    padding: 7,
    color: state.isFocused ? "#2563eb" : "#64748b",
    transition: "color 150ms ease, transform 150ms ease",
    "&:hover": {
      color: "#2563eb",
    },
  }),
  clearIndicator: (base) => ({
    ...base,
    padding: 6,
    color: "#94a3b8",
    "&:hover": {
      color: "#dc2626",
    },
  }),
  menu: (base) => ({
    ...base,
    zIndex: 1000,
    marginTop: 6,
    borderRadius: 12,
    overflow: "hidden",
    border: "1px solid #e2e8f0",
    boxShadow: "0 12px 28px rgba(15, 23, 42, 0.12)",
  }),
  menuList: (base) => ({
    ...base,
    padding: 5,
    maxHeight: 230,
  }),
  option: (base, state) => ({
    ...base,
    padding: "9px 12px",
    borderRadius: 8,
    margin: "2px 0",
    fontSize: 13,
    cursor: state.isDisabled ? "not-allowed" : "pointer",
    color: state.isDisabled
      ? "#94a3b8"
      : state.isSelected
        ? "#ffffff"
        : "#334155",
    backgroundColor: state.isSelected
      ? "#2563eb"
      : state.isFocused
        ? "#eff6ff"
        : "#ffffff",
    opacity: state.isDisabled ? 0.55 : 1,
    "&:active": {
      backgroundColor: state.isDisabled ? "#ffffff" : "#dbeafe",
    },
  }),
  noOptionsMessage: (base) => ({
    ...base,
    padding: "10px 12px",
    fontSize: 12,
    color: "#64748b",
  }),
  menuPortal: (base) => ({
    ...base,
    zIndex: 9999,
  }),
};

function SmartDropdown({
  value,
  onChange,
  options,
  placeholder = "Pilih opsi",
  disabled = false,
  required = false,
  ariaLabel,
}: SmartDropdownProps) {
  const id = useId();


  return (
    <Select<DropdownOption, false>
      instanceId={id}
      inputId={id}
      className="w-full"
      classNamePrefix="smartpond-dropdown"
      options={options}
      value={options.find((option) => option.value === value) ?? null}
      onChange={(selected) => onChange(selected?.value ?? "")}
      placeholder={placeholder}
      isDisabled={disabled}
      isSearchable
      isClearable={false}
      closeMenuOnSelect
      menuPlacement="auto"
      menuPosition="fixed"
      styles={dropdownStyles}
      required={required}
      name={required ? id : undefined}
      aria-label={ariaLabel ?? placeholder}
      noOptionsMessage={({ inputValue }) =>
        inputValue
          ? "Tidak ada pilihan yang cocok"
          : "Tidak ada opsi tersedia"
      }
    />
  );

}


const allOperators: { value: Operator; label: string }[] = [
  { value: "LT", label: "< (Kurang dari)" },
  { value: "LTE", label: "≤ (Kurang dari atau sama dengan)" },
  { value: "GT", label: "> (Lebih besar dari)" },
  { value: "GTE", label: "≥ (Lebih besar dari atau sama dengan)" },
  { value: "EQ", label: "= (Sama dengan)" },
  { value: "NEQ", label: "≠ (Tidak sama dengan)" },
  { value: "BETWEEN", label: "Di antara" },
  { value: "OUTSIDE_RANGE", label: "Di luar rentang" },
];

function createId() {
  return globalThis.crypto.randomUUID();
}

function timeToMinutes(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return Number.NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return Number.NaN;
  return hours * 60 + minutes;
}

function formatWaterThreshold(value?: string): string {
  if (value == null || value.trim() === "") return "-";
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString("id-ID", { maximumFractionDigits: 2 })
    : value;
}

function defaultConditionValues(
  indicator: IndicatorKey,
  option?: IndicatorOption
): Pick<ConditionDraft, "operator" | "value" | "upperValue" | "scheduleType"> {
  if (option?.source === "WATER_QUALITY") {
    return {
      operator: "LT",
      value: option.safeMinimum ?? "",
      upperValue: "",
    };
  }

  if (indicator.startsWith("FEEDER_REMAINING:")) {
    return { operator: "LT", value: "", upperValue: "" };
  }

  if (indicator === "INVENTORY_STOCK" || indicator.startsWith("INVENTORY_STOCK:")) {
    return { operator: "LTE", value: "", upperValue: "" };
  }

  if (indicator === "TIME_OF_DAY") {
    return { operator: "EQ", value: "07:00", upperValue: "" };
  }

  if (indicator === "DAY_OF_WEEK") {
    return { operator: "EQ", value: "1", upperValue: "" };
  }

  return { operator: "EQ", value: "", upperValue: "" };
}

function newCondition(
  indicator: IndicatorKey = "TIME_OF_DAY",
  option?: IndicatorOption
): ConditionDraft {
  return {
    id: createId(),
    indicator,
    deviceId: option?.source === "WATER_QUALITY" ? option.deviceId ?? "" : option?.deviceId ?? "",
    inventoryItemId: "",
    ...defaultConditionValues(indicator, option),
  };
}

function newGroup(): ConditionGroupDraft {
  return {
    id: createId(),
    label: "",
    logicOperator: "AND",
    conditions: [newCondition("TIME_OF_DAY")],
  };
}

function newAction(): InventoryActionDraft {
  return { id: createId(), direction: "OUT", itemId: "", quantity: "" };
}

function minutesToTime(value: string): string {
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return "07:00";
  const safeMinutes = Math.max(0, Math.min(1439, Math.round(minutes)));
  return `${String(Math.floor(safeMinutes / 60)).padStart(2, "0")}:${String(safeMinutes % 60).padStart(2, "0")}`;
}

function initialIndicator(
  condition: ReminderFormInitialRule["conditionGroups"][number]["conditions"][number]
): IndicatorKey {
  if (condition.source === "WATER_QUALITY" && condition.parameter) {
    return condition.parameter;
  }
  if (
    condition.metricKey === "TIME_OF_DAY" ||
    condition.metricKey === "SCHEDULE_INTERVAL_DAYS" ||
    condition.metricKey === "SCHEDULE_WEEKLY" ||
    condition.metricKey === "SCHEDULE_DAILY" ||
    condition.metricKey === "SCHEDULE_MONTHLY"
  ) return "TIME_OF_DAY";
  if (condition.metricKey === "DAY_OF_WEEK") return "DAY_OF_WEEK";
  if (condition.metricKey.startsWith("INVENTORY_STOCK:")) {
    return "INVENTORY_STOCK";
  }
  if (condition.deviceId) {
    return `FEEDER_REMAINING:${condition.deviceId}`;
  }
  return "TIME_OF_DAY";
}

function scheduleTypeFromMetricKey(metricKey: string): ScheduleType {
  if (metricKey === "SCHEDULE_INTERVAL_DAYS") return "INTERVAL_DAYS";
  if (metricKey === "SCHEDULE_WEEKLY") return "WEEKLY";
  if (metricKey === "SCHEDULE_MONTHLY") return "MONTHLY";
  return "DAILY";
}

function initialConditionGroups(initialRule?: ReminderFormInitialRule): ConditionGroupDraft[] {
  if (!initialRule?.conditionGroups.length) return [newGroup()];

  return initialRule.conditionGroups.map((group) => ({
    id: createId(),
    label: group.label ?? "",
    logicOperator: group.logicOperator === "OR" ? "OR" : "AND",
    conditions: group.conditions.map((condition) => {
      const indicator = initialIndicator(condition);
      const isTime = indicator === "TIME_OF_DAY";
      const isWaterQuality = condition.source === "WATER_QUALITY";
      const isWaterRangeOperator = isWaterQuality &&
        (condition.operator === "BETWEEN" || condition.operator === "OUTSIDE_RANGE");
      const isNewSchedule = condition.metricKey.startsWith("SCHEDULE_");
      return {
        id: createId(),
        indicator,
        deviceId: condition.deviceId ?? "",
        inventoryItemId: condition.metricKey.startsWith("INVENTORY_STOCK:")
          ? condition.metricKey.slice("INVENTORY_STOCK:".length)
          : "",
        operator: isTime ? "EQ" : isWaterRangeOperator ? "LT" : condition.operator,
        value: isTime ? minutesToTime(condition.value) : condition.value,
        upperValue: isTime
          ? isNewSchedule && condition.upperValue != null
            ? condition.upperValue
            : ""
          : isWaterQuality ? "" : condition.upperValue ?? "",
        ...(isNewSchedule ? { scheduleType: scheduleTypeFromMetricKey(condition.metricKey) } : {}),
      };
    }),
  }));
}

function operatorsFor(option?: IndicatorOption) {
  // Waktu dievaluasi scheduler per menit. Operator "=" mencegah aturan
  // terpicu terus-menerus sepanjang hari seperti operator > atau ≠.
  if (option?.kind === "time") {
    return allOperators.filter((item) => item.value === "EQ");
  }
  if (option?.kind === "day") {
    return allOperators.filter((item) => item.value === "EQ" || item.value === "NEQ");
  }
  if (option?.source === "WATER_QUALITY") {
    return allOperators.filter((item) => item.value !== "BETWEEN" && item.value !== "OUTSIDE_RANGE");
  }
  // Stok dan sisa pakan tetap menggunakan seluruh operator numerik.
  return allOperators;
}

export default function ReminderFormClient({
  ponds,
  users,
  devices,
  inventoryItems,
  initialRule,
}: Props) {
  const router = useRouter();

  const [name, setName] = useState(initialRule?.name ?? "");
  const [pondId, setPondId] = useState(initialRule?.pondId ?? "");
  const [liveDevices, setLiveDevices] = useState<DeviceOption[]>(devices);
  const [instruction, setInstruction] = useState(initialRule?.instruction ?? "");
  const [assignedToId, setAssignedToId] = useState(initialRule?.assignedToId ?? "");
  const [actionMode, setActionMode] = useState<"MANUAL" | "AUTOMATIC">(
    initialRule?.actionMode === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL"
  );
  const [feederDeviceId, setFeederDeviceId] = useState(initialRule?.feederDeviceId ?? "");
  const [plannedIterationCount, setPlannedIterationCount] = useState(String(initialRule?.plannedIterationCount ?? 1));
  const [groups, setGroups] = useState<ConditionGroupDraft[]>(() => initialConditionGroups(initialRule));
  const [logicBetweenGroups, setLogicBetweenGroups] = useState<"AND" | "OR">(initialRule?.logicBetweenGroups ?? "AND");
  const [inventoryActions, setInventoryActions] = useState<InventoryActionDraft[]>(() =>
    initialRule?.inventoryActions.map((action) => ({
      id: createId(),
      direction: action.direction,
      itemId: action.itemId,
      quantity: action.quantity,
    })) ?? []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const pond = ponds.find((item) => item.id === pondId);

  // Refresh the selected pond's device presence from Firebase RTDB while the
  // rule builder is open. Connectivity is shown separately from administrative activity.
  useEffect(() => {
    if (!pondId) {
      setLiveDevices([]);
      return;
    }

    let cancelled = false;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    async function refreshDevices() {
      controller = new AbortController();
      try {
        const response = await fetch(
          `/api/devices?pondId=${encodeURIComponent(pondId)}`,
          { cache: "no-store", signal: controller.signal }
        );
        const json = await response.json();
        if (!response.ok || !json.success) {
          throw new Error(json.message || "Gagal memperbarui status perangkat.");
        }
        if (!cancelled) {
          setLiveDevices(Array.isArray(json.data) ? json.data : []);
        }
      } catch (caught) {
        if (!(caught instanceof Error && caught.name === "AbortError")) {
          console.error("REMINDER_LIVE_DEVICE_REFRESH_ERROR", caught);
        }
      } finally {
        if (!cancelled) {
          timer = window.setTimeout(() => void refreshDevices(), 5_000);
        }
      }
    }

    void refreshDevices();
    return () => {
      cancelled = true;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, [pondId]);

  // Keep the selected pond filter here so device indicators cannot leak
  // across ponds. Administrative activity controls availability; online status
  // is displayed separately and does not hide an active device from the form.
  const pondDevices = useMemo(
    () => liveDevices.filter(
      (device) => device.pondId === pondId && device.isActive
    ),
    [liveDevices, pondId]
  );
  const activeSensors = pondDevices.filter((device) => device.type === "SENSOR");
  const activeFeeders = pondDevices.filter((device) => device.type === "FEEDER");
  const hasActiveDevices = activeSensors.length > 0 || activeFeeders.length > 0;
  const hasOnlineActiveDevices = pondDevices.some((device) => device.isOnline);
  const hasOfflineActiveDevices = pondDevices.some((device) => !device.isOnline);
  const assignableUsers = useMemo(
    () => users.filter((user) => user.role === "PENGELOLA"),
    [users]
  );

  const indicatorOptions: IndicatorOption[] = useMemo(() => {
    const options: IndicatorOption[] = [];

    if (activeSensors.length > 0 && pond) {
      options.push(
        {
          value: "PH",
          label: "pH Air",
          deviceId: activeSensors[0]?.id ?? "",
          unit: "pH",
          kind: "number",
          source: "WATER_QUALITY",
          parameter: "PH",
          metricKey: "PH",
          safeMinimum: pond.phMinimum,
          safeMaximum: pond.phMaximum,
          hint: `Rentang aman pH: ${pond.phMinimum}–${pond.phMaximum} pH. Nilai ini mengikuti ambang batas yang diatur melalui IF-3 dan ditampilkan pada IF-2.`,
        },
        {
          value: "TEMPERATURE",
          label: "Suhu Air",
          deviceId: activeSensors[0]?.id ?? "",
          unit: "°C",
          kind: "number",
          source: "WATER_QUALITY",
          parameter: "TEMPERATURE",
          metricKey: "TEMPERATURE",
          safeMinimum: pond.temperatureMinimum,
          safeMaximum: pond.temperatureMaximum,
          hint: `Rentang aman suhu: ${pond.temperatureMinimum}–${pond.temperatureMaximum} °C. Nilai ini mengikuti ambang batas yang diatur melalui IF-3 dan ditampilkan pada IF-2.`,
        },
        {
          value: "TDS",
          label: "TDS (Total Dissolved Solids)",
          deviceId: activeSensors[0]?.id ?? "",
          unit: "mg/L",
          kind: "number",
          source: "WATER_QUALITY",
          parameter: "TDS",
          metricKey: "TDS",
          safeMinimum: pond.tdsMinimum,
          safeMaximum: pond.tdsMaximum,
          hint: `Rentang aman TDS: ${pond.tdsMinimum}–${pond.tdsMaximum} mg/L. Nilai ini mengikuti ambang batas yang diatur melalui IF-3 dan ditampilkan pada IF-2.`,
        }
      );
    }

    // Jam dan Hari merupakan indikator virtual dan selalu tersedia tanpa perangkat.
    // Keduanya dipilih secara terpisah agar dapat digabungkan dengan AND/OR.
    options.push({
      value: "TIME_OF_DAY",
      label: "Jam",
      unit: "WIB",
      kind: "time",
      source: "DEVICE_TELEMETRY",
      metricKey: "TIME_OF_DAY",
      hint: "Jam menggunakan zona Asia/Jakarta dan dievaluasi scheduler setiap menit. Contoh: Jam = 07:00.",
    });
    options.push({
      value: "DAY_OF_WEEK",
      label: "Hari",
      unit: "hari",
      kind: "day",
      source: "DEVICE_TELEMETRY",
      metricKey: "DAY_OF_WEEK",
      hint: "Pilih hari Senin sampai Minggu. Untuk jadwal mingguan, gabungkan indikator Hari dan Jam menggunakan logika DAN.",
    });

    // Stok merupakan indikator global. Barang dipilih pada field terpisah
    // agar satu indikator Stok dapat digunakan untuk semua item persediaan.
    if (inventoryItems.length > 0) {
      options.push({
        value: "INVENTORY_STOCK",
        label: "Stok",
        unit: "",
        kind: "number",
        source: "DEVICE_TELEMETRY",
        metricKey: "INVENTORY_STOCK",
        hint: "Pilih barang persediaan, lalu tentukan operator dan nilai stok pemicu. Stok berlaku bersama untuk seluruh tambak dan notifikasi dikirim ke seluruh akun Pengelola.",
      });
    }

    // Setiap feeder yang aktif pada kolam terpilih menjadi indikator tersendiri.
    for (const feeder of activeFeeders) {
      options.push({
        value: `FEEDER_REMAINING:${feeder.id}`,
        label: `Persentase Sisa Pakan Feeder (${feeder.name || feeder.deviceCode})`,
        unit: "%",
        kind: "number",
        source: "DEVICE_TELEMETRY",
        deviceId: feeder.id,
        metricKey: "HOPPER_REMAINING_PERCENT",
        hint: `Data berasal dari sensor HC-SR04 pada ${feeder.deviceCode}. Perangkat perlu mengirim HOPPER_REMAINING_PERCENT dalam rentang 0–100%.`,
      });


    }

    return options;
  }, [activeSensors.length, activeFeeders, pond, inventoryItems]);

  const hasInventoryStockIndicator = groups.some((group) =>
    group.conditions.some((condition) =>
      condition.indicator === "INVENTORY_STOCK" ||
      condition.indicator.startsWith("INVENTORY_STOCK:")
    )
  );

  const hasPondScopedIndicator = groups.some((group) =>
    group.conditions.some((condition) => {
      const option = indicatorOptions.find((item) => item.value === condition.indicator);
      return option?.source === "WATER_QUALITY" || Boolean(option?.deviceId);
    })
  );
  const requiresPond =
    hasPondScopedIndicator || actionMode === "AUTOMATIC";
  function optionFor(key: IndicatorKey) {
    return indicatorOptions.find((option) => option.value === key);
  }

  function updateCondition(
    groupId: string,
    conditionId: string,
    patch: Partial<ConditionDraft>
  ) {
    setGroups((current) =>
      current.map((group) =>
        group.id !== groupId
          ? group
          : {
            ...group,
            conditions: group.conditions.map((condition) =>
              condition.id !== conditionId
                ? condition
                : { ...condition, ...patch }
            ),
          }
      )
    );
  }

  function updateGroup(groupId: string, patch: Partial<ConditionGroupDraft>) {
    setGroups((current) =>
      current.map((group) => (group.id === groupId ? { ...group, ...patch } : group))
    );
  }

  function changeIndicator(
    groupId: string,
    condition: ConditionDraft,
    nextIndicator: IndicatorKey
  ) {
    const option = optionFor(nextIndicator);
    updateCondition(groupId, condition.id, {
      indicator: nextIndicator,
      deviceId: option?.source === "WATER_QUALITY" ? option.deviceId ?? "" : option?.deviceId ?? "",
      inventoryItemId: "",
      ...defaultConditionValues(nextIndicator, option),
    });
    if (nextIndicator === "INVENTORY_STOCK" || nextIndicator.startsWith("INVENTORY_STOCK:")) {
      setActionMode("MANUAL");
      setFeederDeviceId("");
    }
  }

  function changeOperator(
    groupId: string,
    condition: ConditionDraft,
    nextOperator: Operator
  ) {
    const option = optionFor(condition.indicator);
    let value = condition.value;
    let upperValue = "";

    if (option?.source === "WATER_QUALITY") {
      const previousWasUpper = condition.operator === "GT" || condition.operator === "GTE";
      const previousWasLower = condition.operator === "LT" || condition.operator === "LTE";
      if (nextOperator === "GT" || nextOperator === "GTE") {
        value = previousWasUpper ? condition.value : (option.safeMaximum ?? condition.value);
      } else if (nextOperator === "LT" || nextOperator === "LTE") {
        value = previousWasLower ? condition.value : (option.safeMinimum ?? condition.value);
      } else {
        value = condition.value || option.safeMinimum || "";
      }
      upperValue = "";
    } else if (nextOperator === "BETWEEN" || nextOperator === "OUTSIDE_RANGE") {
      // For time and feeder values, keep the first value and ask the user for
      // the second boundary. A day indicator does not expose range operators.
      upperValue = condition.operator === "BETWEEN" || condition.operator === "OUTSIDE_RANGE" ? condition.upperValue : "";
    }

    updateCondition(groupId, condition.id, {
      operator: nextOperator,
      value,
      upperValue,
    });
  }

  function addCondition(groupId: string) {
    setGroups((current) =>
      current.map((group) => {
        if (group.id !== groupId) return group;
        const preferredIndicator =
          group.conditions[group.conditions.length - 1]?.indicator ??
          indicatorOptions[0]?.value;
        if (!preferredIndicator) return group;
        const option = optionFor(preferredIndicator);
        return {
          ...group,
          conditions: [
            ...group.conditions,
            newCondition(preferredIndicator, option),
          ],
        };
      })
    );
  }

  function addGroup() {
    const preferredIndicator =
      groups[groups.length - 1]?.conditions[0]?.indicator ??
      indicatorOptions[0]?.value;
    if (!preferredIndicator) return;

    const group = {
      id: createId(),
      label: "",
      logicOperator: "AND" as const,
      conditions: [newCondition(preferredIndicator, optionFor(preferredIndicator))],
    };
    setGroups((current) => [...current, group]);
  }

  function changePond(nextPondId: string) {
    setPondId(nextPondId);
    // Pertahankan indikator persediaan dan waktu/hari yang tidak terikat
    // pada kolam. Indikator sensor/feeder dari kolam sebelumnya dibuang.
    setGroups((current) => {
      const preserved = current
        .map((group) => ({
          ...group,
          conditions: group.conditions.filter((condition) =>
            condition.indicator === "INVENTORY_STOCK" ||
            condition.indicator.startsWith("INVENTORY_STOCK:") ||
            condition.indicator === "TIME_OF_DAY" ||
            condition.indicator === "DAY_OF_WEEK"
          ),
        }))
        .filter((group) => group.conditions.length > 0);
      return preserved.length ? preserved : [newGroup()];
    });
    setFeederDeviceId("");
    setActionMode("MANUAL");
  }

  function makeConditionPayload(condition: ConditionDraft) {
    const option = optionFor(condition.indicator);
    if (!option) {
      throw new Error(
        "Indikator tidak tersedia. Pastikan perangkat sensor/feeder aktif dan sudah ditautkan ke kolam yang dipilih."
      );
    }

    if (condition.indicator === "INVENTORY_STOCK" || condition.indicator.startsWith("INVENTORY_STOCK:")) {
      const legacyItemId = condition.indicator.startsWith("INVENTORY_STOCK:")
        ? condition.indicator.slice("INVENTORY_STOCK:".length)
        : "";
      const itemId = condition.inventoryItemId || legacyItemId;
      const selectedItem = inventoryItems.find((item) => item.id === itemId);

      if (!selectedItem) {
        throw new Error("Pilih barang persediaan pada field Pilih Stok.");
      }
      if (!condition.value.trim()) {
        throw new Error(`Nilai stok untuk ${selectedItem.name} wajib diisi.`);
      }

      const stockValue = Number(condition.value);
      const decimals = condition.value.split(".")[1]?.length ?? 0;
      if (!Number.isFinite(stockValue) || stockValue < 0 || decimals > 3) {
        throw new Error(`Nilai stok ${selectedItem.name} harus berupa angka minimal 0 dengan maksimal tiga angka desimal.`);
      }

      let stockUpperValue: number | null = null;
      if (condition.operator === "BETWEEN" || condition.operator === "OUTSIDE_RANGE") {
        if (!condition.upperValue.trim()) {
          throw new Error(`Nilai batas kedua untuk stok ${selectedItem.name} wajib diisi.`);
        }
        stockUpperValue = Number(condition.upperValue);
        const upperDecimals = condition.upperValue.split(".")[1]?.length ?? 0;
        if (!Number.isFinite(stockUpperValue) || stockUpperValue < 0 || upperDecimals > 3 || stockValue >= stockUpperValue) {
          throw new Error(`Nilai batas kedua stok ${selectedItem.name} harus lebih besar dari nilai pertama dan maksimal tiga angka desimal.`);
        }
      }

      return {
        source: "DEVICE_TELEMETRY",
        parameter: null,
        deviceId: null,
        metricKey: `INVENTORY_STOCK:${selectedItem.id}`,
        operator: condition.operator,
        value: stockValue,
        upperValue: stockUpperValue,
        unit: selectedItem.unit || null,
      };
    }

    if (!condition.value.trim()) {
      throw new Error(`Nilai indikator ${option.label} wajib diisi.`);
    }
    const sensorDeviceId = option.source === "WATER_QUALITY"
      ? activeSensors.find((device) => device.id === condition.deviceId)?.id ?? activeSensors[0]?.id ?? ""
      : "";
    if (option.source === "WATER_QUALITY" && !sensorDeviceId) {
      throw new Error(`Tidak ada perangkat sensor aktif pada kolam untuk indikator ${option.label}.`);
    }

    // Jam dan Hari disimpan sebagai indikator virtual. Aturan baru memakai
    // TIME_OF_DAY dan DAY_OF_WEEK secara terpisah tanpa perangkat IoT.
    if (condition.indicator === "TIME_OF_DAY") {
      const timeValue = timeToMinutes(condition.value);
      if (!Number.isInteger(timeValue) || timeValue < 0 || timeValue > 1439) {
        throw new Error("Jam harus berada pada rentang 00:00 sampai 23:59.");
      }

      // Trigger baru memakai Jam secara langsung. Hari disimpan sebagai
      // indikator DAY_OF_WEEK terpisah dan digabungkan melalui AND/OR.
      if (!condition.scheduleType) {
        return {
          source: "DEVICE_TELEMETRY",
          parameter: null,
          deviceId: null,
          metricKey: "TIME_OF_DAY",
          operator: "EQ",
          value: timeValue,
          upperValue: null,
          unit: "WIB",
        };
      }

      // Pertahankan kompatibilitas aturan lama yang tersimpan sebagai SCHEDULE_*.
      const scheduleType = condition.scheduleType;
      let metricKey: string;
      let upperValue: number | null = null;

      if (scheduleType === "INTERVAL_DAYS") {
        const intervalDays = Number(condition.upperValue);
        if (!Number.isInteger(intervalDays) || intervalDays < 1 || intervalDays > 365) {
          throw new Error("Interval hari harus berupa bilangan bulat antara 1 sampai 365.");
        }
        metricKey = "SCHEDULE_INTERVAL_DAYS";
        upperValue = intervalDays;
      } else if (scheduleType === "WEEKLY") {
        const weekday = Number(condition.upperValue);
        if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
          throw new Error("Pilih hari pemicu dari Senin sampai Minggu.");
        }
        metricKey = "SCHEDULE_WEEKLY";
        upperValue = weekday;
      } else if (scheduleType === "MONTHLY") {
        const dayOfMonth = Number(condition.upperValue);
        if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
          throw new Error("Tanggal pemicu harus berada pada rentang 1 sampai 31.");
        }
        metricKey = "SCHEDULE_MONTHLY";
        upperValue = dayOfMonth;
      } else {
        metricKey = "SCHEDULE_DAILY";
      }

      return {
        source: "DEVICE_TELEMETRY",
        parameter: null,
        deviceId: null,
        metricKey,
        operator: "EQ",
        value: timeValue,
        upperValue,
        unit: "WIB",
      };
    }

    let value: number;
    let upperValue: number | null = null;

    value = Number(condition.value);

    if (!Number.isFinite(value)) {
      throw new Error(`Nilai indikator ${option.label} belum valid.`);
    }
    if (option.metricKey === "HOPPER_REMAINING_PERCENT" && (value < 0 || value > 100)) {
      throw new Error("Persentase sisa pakan harus berada pada rentang 0 sampai 100%.");
    }

    if (option.kind === "time" && (!Number.isInteger(value) || value < 0 || value > 1439)) {
      throw new Error("Jam harus berada pada rentang 00:00 sampai 23:59.");
    }
    if (option.kind === "day" && (!Number.isInteger(value) || value < 1 || value > 7 || !["EQ", "NEQ"].includes(condition.operator))) {
      throw new Error("Hari harus dipilih dari Senin sampai Minggu.");
    }

    if (condition.operator === "BETWEEN" || condition.operator === "OUTSIDE_RANGE") {
      if (!condition.upperValue.trim()) {
        throw new Error(`Nilai batas kedua ${option.label} wajib diisi.`);
      }
      upperValue = option.kind === "time" ? timeToMinutes(condition.upperValue) : Number(condition.upperValue);
      if (!Number.isFinite(upperValue)) {
        throw new Error(`Nilai batas kedua ${option.label} belum valid.`);
      }
      if (option.metricKey === "HOPPER_REMAINING_PERCENT" && (upperValue < 0 || upperValue > 100)) {
        throw new Error("Batas persentase sisa pakan harus berada pada rentang 0 sampai 100%.");
      }
      if (value >= upperValue) {
        throw new Error(
          option.kind === "time"
            ? "Rentang jam harus berurutan dan tidak boleh melewati tengah malam."
            : `Nilai pertama ${option.label} harus lebih kecil dari nilai kedua.`
        );
      }
      if (option.kind === "time" && (!Number.isInteger(upperValue) || upperValue > 1439)) {
        throw new Error("Batas akhir jam harus berada pada rentang 00:00 sampai 23:59.");
      }
    }

    if (option.source === "WATER_QUALITY") {
      const decimals = condition.value.split(".")[1]?.length ?? 0;
      const upperDecimals = condition.upperValue.split(".")[1]?.length ?? 0;
      if (decimals > 2 || upperDecimals > 2) {
        throw new Error(`${option.label} maksimal menggunakan dua angka di belakang koma.`);
      }
    }

    return {
      source: option.source,
      parameter: option.parameter ?? null,
      deviceId: option.source === "WATER_QUALITY" ? sensorDeviceId : option.deviceId ?? null,
      metricKey: option.metricKey,
      operator: condition.operator,
      value,
      upperValue,
      unit: option.unit || null,
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    try {
      if (!name.trim()) throw new Error("Nama jadwal/pengingat wajib diisi.");
      const hasInventoryStockIndicator = groups.some((group) =>
        group.conditions.some((condition) =>
          condition.indicator === "INVENTORY_STOCK" ||
          condition.indicator.startsWith("INVENTORY_STOCK:")
        )
      );
      const hasPondScopedIndicator = groups.some((group) =>
        group.conditions.some((condition) => {
          const option = optionFor(condition.indicator);
          return option?.source === "WATER_QUALITY" || Boolean(option?.deviceId);
        })
      );

      // Kolam wajib dipilih jika menggunakan indikator sensor/feeder
      // ATAU menjalankan tindakan Auto-Feeder.
      const requiresPond =
        hasPondScopedIndicator || actionMode === "AUTOMATIC";

      // Validasi kolam sasaran.
      if (requiresPond && !pondId) {
        throw new Error(
          "Kolam sasaran wajib dipilih untuk tindakan Auto-Feeder atau indikator sensor/feeder."
        );
      }

      // Pastikan perangkat feeder benar-benar terhubung
      // dengan kolam yang dipilih.
      if (actionMode === "AUTOMATIC") {
        const selectedFeeder = activeFeeders.find(
          (device) =>
            device.id === feederDeviceId &&
            device.pondId === pondId
        );

        if (!selectedFeeder) {
          throw new Error(
            "Pilih perangkat Auto-Feeder aktif yang terhubung dengan kolam sasaran."
          );
        }
      }

      if (requiresPond && !pondId) {
        throw new Error(
          "Kolam sasaran wajib dipilih untuk tindakan Auto-Feeder atau indikator sensor/feeder."
        );
      }
      if (hasInventoryStockIndicator && actionMode !== "MANUAL") {
        throw new Error("Pemicu stok hanya dapat ditugaskan kepada Pengelola Tambak.");
      }
      if (!instruction.trim()) throw new Error("Catatan/instruksi prosedur standar wajib diisi.");
      if (!groups.length || groups.some((group) => !group.conditions.length)) {
        throw new Error("Setiap grup harus memiliki minimal satu indikator.");
      }
      if (groups.length > 10 || groups.some((group) => group.conditions.length > 20)) {
        throw new Error("Maksimal 10 grup dan 20 indikator per grup.");
      }

      const iterationCount = Number(plannedIterationCount);
      if (!Number.isInteger(iterationCount) || iterationCount < 1) {
        throw new Error("Jumlah iterasi minimal 1.");
      }
      if (actionMode === "MANUAL" && !assignedToId) {
        throw new Error("Pilih akun Pengelola Tambak yang akan menjadi pelaksana tugas.");
      }
      if (actionMode === "AUTOMATIC" && !feederDeviceId) {
        throw new Error("Pilih perangkat Auto-Feeder yang akan menjalankan perintah throw.");
      }

      const containsClockIndicator = groups.some((group) =>
        group.conditions.some(
          (condition) => condition.indicator === "TIME_OF_DAY" || condition.indicator === "DAY_OF_WEEK"
        )
      );
      if (actionMode === "AUTOMATIC" && !containsClockIndicator) {
        throw new Error("Auto-Feeder harus memiliki indikator Hari dan/atau Waktu sebagai jadwal pemicu.");
      }

      const conditionGroups = groups.map((group, groupIndex) => ({
        label: group.label.trim() || `Grup ${groupIndex + 1}`,
        groupOrder: groupIndex + 1,
        logicOperator: group.logicOperator,
        conditions: group.conditions.map((condition) => {
          const option = optionFor(condition.indicator);
          if (!option) {
            throw new Error("Salah satu indikator sudah tidak tersedia. Periksa status perangkat pada FR-7.");
          }
          return makeConditionPayload(condition);
        }),
      }));

      const cleanInventory = actionMode !== "MANUAL"
        ? []
        : inventoryActions
          .filter((item) => item.itemId || item.quantity.trim())
          .map((item) => {
            const quantity = Number(item.quantity);
            if (!item.itemId || !Number.isFinite(quantity) || quantity <= 0) {
              throw new Error("Template mutasi barang harus memiliki barang dan jumlah lebih dari 0.");
            }
            return { direction: item.direction, itemId: item.itemId, quantity };
          });

      const payload = {
        name: name.trim(),
        triggerType: "DEVICE_METRIC",
        pondId: requiresPond ? pondId : null,
        actionMode,
        assignedToId: actionMode === "MANUAL" ? assignedToId : null,
        feederDeviceId: actionMode === "MANUAL" ? null : feederDeviceId,
        instruction: instruction.trim(),
        plannedIterationCount: iterationCount,
        logicBetweenGroups,
        scheduleTimezone: "Asia/Jakarta",
        conditionGroups,
        inventoryActions: cleanInventory,
      };

      setSaving(true);
      const response = await fetch(
        initialRule ? `/api/reminders/${initialRule.id}` : "/api/reminders",
        {
          method: initialRule ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menyimpan jadwal dan pengingat.");
      }

      notifyApp({
        type: "success",
        title: initialRule ? "Pengingat berhasil diperbarui" : "Pengingat berhasil dibuat",
        message: "Konfigurasi jadwal dan trigger berhasil disimpan.",
      });
      router.push("/reminders");
      router.refresh();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Gagal menyimpan jadwal dan pengingat.";
      setError(message);
      notifyApp({ type: "error", title: "Pengingat gagal disimpan", message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="min-h-[calc(100vh-7rem)] pb-24">
      <div className="mx-auto w-full max-w-[1180px] space-y-5">
        <header>
          <h1 className="text-xl font-bold text-slate-900">Jadwal & Pengingat</h1>
          <p className="mt-1 text-xs text-slate-500">
            Atur pemicu dari sensor kualitas air, feeder, persediaan, hari, dan waktu. Daftar barang dan satuan stok mengikuti master persediaan FR-6.
          </p>
        </header>

        <section className="space-y-2">
          <label className={labelClass}>
            Nama Jadwal / Pengingat <span className="text-red-500">*</span>
          </label>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Penggantian Air Darurat TDS Kolam 1"
            className={inputClass}
            maxLength={150}
            required
          />
        </section>

        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">1</span>
            Pilih Kolam Sasaran
          </h2>
          <div className="max-w-[420px]">
            <label className={labelClass}>
              Kolam {requiresPond && <span className="text-red-500">*</span>}
            </label>
            <SmartDropdown
              value={pondId}
              onChange={changePond}
              options={[
                { value: "", label: "Seluruh Tambak" },
                ...ponds.map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              ]}
              placeholder="Pilih kolam aktif atau seluruh tambak"
              required={requiresPond}
              ariaLabel="Kolam sasaran"
            />

            {ponds.length === 0 && hasPondScopedIndicator && (
              <p className="mt-1 text-[11px] text-amber-700">Belum ada kolam aktif. Aktifkan atau tambahkan kolam melalui FR-7.</p>
            )}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">2</span>
            Konfigurasi Trigger
          </h2>

          {groups.map((group, groupIndex) => (
            <div key={group.id} className={cardClass}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-blue-700 px-2 py-1 text-[11px] font-bold text-white">Grup {groupIndex + 1}</span>
                  <span className="text-xs font-semibold text-slate-800">Kondisi Parameter Sensor & Alat IoT</span>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] ${hasOnlineActiveDevices && !hasOfflineActiveDevices ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                  {hasOnlineActiveDevices ? <Wifi size={12} /> : <WifiOff size={12} />}
                  {hasActiveDevices
                    ? hasOfflineActiveDevices
                      ? "Perangkat aktif · ada yang offline"
                      : "Perangkat aktif & online"
                    : "Jam dan Hari tersedia · belum ada perangkat aktif"}
                </span>
              </div>

              <div className="space-y-3">
                {group.conditions.map((condition, conditionIndex) => {
                  const option = optionFor(condition.indicator);
                  const isClockSchedule = condition.indicator === "TIME_OF_DAY";
                  const scheduleType = condition.scheduleType ?? "DAILY";
                  const isLegacyClockSchedule = isClockSchedule && Boolean(condition.scheduleType);
                  const isWaterQuality = option?.source === "WATER_QUALITY";
                  const rangeOperator = !isClockSchedule && !isWaterQuality && (condition.operator === "BETWEEN" || condition.operator === "OUTSIDE_RANGE");
                  const isInventoryStock =
                    condition.indicator === "INVENTORY_STOCK" ||
                    condition.indicator.startsWith("INVENTORY_STOCK:");
                  const selectedInventoryItem = inventoryItems.find((item) =>
                    item.id === (condition.inventoryItemId ||
                      (condition.indicator.startsWith("INVENTORY_STOCK:")
                        ? condition.indicator.slice("INVENTORY_STOCK:".length)
                        : ""))
                  );
                  const valueLabel = isWaterQuality
                    ? "Nilai"
                    : isInventoryStock
                      ? "Nilai Stok"
                      : option?.value.startsWith("FEEDER_REMAINING:")
                        ? "Batas Sisa Pakan"
                        : "Nilai Ambang Batas";
                  const valueUnit = isInventoryStock
                    ? selectedInventoryItem?.unit ?? "-"
                    : option?.unit ?? "-";
                  const numberStep = option?.source === "WATER_QUALITY" ? "0.01" : "0.001";

                  return (
                    <div key={condition.id} className="space-y-2">
                      <div className="rounded-lg border border-slate-300 bg-white p-3">
                        <div className={`grid gap-3 ${isLegacyClockSchedule ? "md:grid-cols-[1.1fr_1fr_1fr_1fr_1fr_auto]" : isWaterQuality ? "md:grid-cols-[1.2fr_1fr_1fr_auto]" : isInventoryStock ? "md:grid-cols-[1.2fr_1.2fr_1fr_1fr_auto]" : "md:grid-cols-[1.35fr_1fr_1fr_auto]"} md:items-end`}>
                          <label>
                            <span className={labelClass}>Indikator Parameter <span className="text-red-500">*</span></span>
                            <SmartDropdown
                              value={condition.indicator}
                              onChange={(value) =>
                                changeIndicator(group.id, condition, value as IndicatorKey)
                              }
                              options={indicatorOptions.map((item) => ({
                                value: item.value,
                                label: item.label,
                              }))}
                              placeholder="Pilih indikator"
                              required
                              ariaLabel="Indikator parameter"
                            />
                          </label>

                          {isInventoryStock && (
                            <label>
                              <span className={labelClass}>Pilih Stok <span className="text-red-500">*</span></span>
                              <SmartDropdown
                                value={condition.inventoryItemId || (condition.indicator.startsWith("INVENTORY_STOCK:")
                                  ? condition.indicator.slice("INVENTORY_STOCK:".length)
                                  : "")}
                                onChange={(value) => updateCondition(group.id, condition.id, {
                                  inventoryItemId: value,
                                  value: "",
                                  upperValue: "",
                                })}
                                options={inventoryItems.map((item) => ({
                                  value: item.id,
                                  label: `${item.name} — stok saat ini ${item.currentStock} ${item.unit}`,
                                }))}
                                placeholder="Cari atau pilih stok"
                                required
                                ariaLabel="Pilih stok persediaan"
                              />
                            </label>
                          )}
                          {isLegacyClockSchedule ? (
                            <>
                              <label>
                                <span className={labelClass}>Jenis Jadwal <span className="text-red-500">*</span></span>
                                <SmartDropdown
                                  value={scheduleType}
                                  onChange={(value) => {
                                    const nextType = value as ScheduleType;
                                    updateCondition(group.id, condition.id, {
                                      scheduleType: nextType,
                                      operator: "EQ",
                                      upperValue:
                                        nextType === "INTERVAL_DAYS"
                                          ? "3"
                                          : nextType === "WEEKLY" || nextType === "MONTHLY"
                                            ? "1"
                                            : "",
                                    });
                                  }}
                                  options={[
                                    { value: "INTERVAL_DAYS", label: "Setiap beberapa hari" },
                                    { value: "WEEKLY", label: "Hari tertentu setiap minggu" },
                                    { value: "DAILY", label: "Setiap hari" },
                                    { value: "MONTHLY", label: "Tanggal tertentu setiap bulan" },
                                  ]}
                                  placeholder="Pilih jenis jadwal"
                                  ariaLabel="Jenis jadwal"
                                />
                              </label>

                              {scheduleType === "INTERVAL_DAYS" ? (
                                <label>
                                  <span className={labelClass}>Setiap Berapa Hari <span className="text-red-500">*</span></span>
                                  <input
                                    type="number"
                                    min="1"
                                    max="365"
                                    step="1"
                                    value={condition.upperValue || "3"}
                                    onChange={(event) => updateCondition(group.id, condition.id, { upperValue: event.target.value })}
                                    className={inputClass}
                                    placeholder="Contoh: 3"
                                    required
                                  />
                                </label>
                              ) : scheduleType === "WEEKLY" ? (
                                <label>
                                  <span className={labelClass}>Hari Pemicu <span className="text-red-500">*</span></span>
                                  <SmartDropdown
                                    value={condition.upperValue || "1"}
                                    onChange={(value) =>
                                      updateCondition(group.id, condition.id, { upperValue: value })
                                    }
                                    options={[
                                      { value: "1", label: "Senin" },
                                      { value: "2", label: "Selasa" },
                                      { value: "3", label: "Rabu" },
                                      { value: "4", label: "Kamis" },
                                      { value: "5", label: "Jumat" },
                                      { value: "6", label: "Sabtu" },
                                      { value: "7", label: "Minggu" },
                                    ]}
                                    placeholder="Pilih hari"
                                    required
                                    ariaLabel="Hari pemicu"
                                  />
                                </label>
                              ) : scheduleType === "MONTHLY" ? (
                                <label>
                                  <span className={labelClass}>Tanggal Pemicu <span className="text-red-500">*</span></span>
                                  <SmartDropdown
                                    value={condition.upperValue || "1"}
                                    onChange={(value) =>
                                      updateCondition(group.id, condition.id, { upperValue: value })
                                    }
                                    options={Array.from({ length: 31 }, (_, index) => {
                                      const day = index + 1;
                                      return { value: String(day), label: `Tanggal ${day}` };
                                    })}
                                    placeholder="Pilih tanggal"
                                    required
                                    ariaLabel="Tanggal pemicu"
                                  />
                                </label>
                              ) : (
                                <div>
                                  <span className={labelClass}>Pengulangan</span>
                                  <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-600">
                                    Setiap hari
                                  </div>
                                </div>
                              )}

                              <label>
                                <span className={labelClass}>Waktu Pemicu (WIB) <span className="text-red-500">*</span></span>
                                <input
                                  type="time"
                                  step={60}
                                  value={condition.value}
                                  onChange={(event) => updateCondition(group.id, condition.id, { value: event.target.value })}
                                  className={inputClass}
                                  required
                                />
                              </label>
                            </>
                          ) : isClockSchedule ? (
                            <>
                              <label>
                                <span className={labelClass}>Operator <span className="text-red-500">*</span></span>
                                <SmartDropdown
                                  value="EQ"
                                  onChange={() => undefined}
                                  options={[{ value: "EQ", label: "= (Sama dengan)" }]}
                                  ariaLabel="Operator jam"
                                />
                              </label>
                              <label>
                                <span className={labelClass}>Jam (WIB) <span className="text-red-500">*</span></span>
                                <input
                                  type="time"
                                  step={60}
                                  value={condition.value}
                                  onChange={(event) => updateCondition(group.id, condition.id, { value: event.target.value })}
                                  className={inputClass}
                                  required
                                />
                              </label>
                            </>
                          ) : (
                            <>
                              <label>
                                <span className={labelClass}>Operator <span className="text-red-500">*</span></span>
                                <SmartDropdown
                                  value={condition.operator}
                                  onChange={(value) =>
                                    changeOperator(group.id, condition, value as Operator)
                                  }
                                  options={operatorsFor(option).map((item) => ({
                                    value: item.value,
                                    label: item.label,
                                  }))}
                                  placeholder="Pilih operator"
                                  ariaLabel="Operator kondisi"
                                />
                              </label>

                              <label>
                                <span className={labelClass}>{option?.kind === "day" ? "Hari" : valueLabel} <span className="text-red-500">*</span></span>
                                {option?.kind === "day" ? (
                                  <SmartDropdown
                                    value={condition.value}
                                    onChange={(value) =>
                                      updateCondition(group.id, condition.id, { value })
                                    }
                                    options={[
                                      { value: "1", label: "Senin" },
                                      { value: "2", label: "Selasa" },
                                      { value: "3", label: "Rabu" },
                                      { value: "4", label: "Kamis" },
                                      { value: "5", label: "Jumat" },
                                      { value: "6", label: "Sabtu" },
                                      { value: "7", label: "Minggu" },
                                    ]}
                                    placeholder="Pilih hari"
                                    required
                                    ariaLabel="Hari kondisi"
                                  />
                                ) : (
                                  <div className="relative">
                                    <input
                                      type="number"
                                      min={option?.source === "DEVICE_TELEMETRY" ? "0" : undefined}
                                      step={numberStep}
                                      value={condition.value}
                                      onChange={(event) => updateCondition(group.id, condition.id, { value: event.target.value })}
                                      className={`${inputClass} pr-16`}
                                      placeholder="Masukkan nilai"
                                      required
                                    />
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-600">
                                      {valueUnit}
                                    </span>
                                  </div>
                                )}
                              </label>
                            </>
                          )}

                          <button
                            type="button"
                            disabled={group.conditions.length === 1}
                            onClick={() => updateGroup(group.id, { conditions: group.conditions.filter((item) => item.id !== condition.id) })}
                            className="h-10 rounded-lg border border-slate-200 px-3 text-slate-500 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
                            aria-label="Hapus indikator"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {rangeOperator && (
                          <div className="mt-3 grid max-w-md gap-2 sm:grid-cols-2">
                            <label>
                              <span className={labelClass}>Nilai Batas Kedua <span className="text-red-500">*</span></span>
                              {option?.kind === "time" ? (
                                <input
                                  type="time"
                                  step={60}
                                  value={condition.upperValue}
                                  onChange={(event) => updateCondition(group.id, condition.id, { upperValue: event.target.value })}
                                  className={inputClass}
                                  required
                                />
                              ) : (
                                <div className="relative">
                                  <input
                                    type="number"
                                    min={option?.source === "DEVICE_TELEMETRY" ? "0" : undefined}
                                    step={numberStep}
                                    value={condition.upperValue}
                                    onChange={(event) => updateCondition(group.id, condition.id, { upperValue: event.target.value })}
                                    className={`${inputClass} pr-16`}
                                    placeholder="Masukkan batas kedua"
                                    required
                                  />
                                  <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-600">{valueUnit}</span>
                                </div>
                              )}
                            </label>
                          </div>
                        )}

                        {option && (
                          <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-5 text-slate-500">
                            <Info size={12} className="mt-0.5 shrink-0 text-blue-600" />
                            <span>
                              {isWaterQuality
                                ? `Ambang batas: ${formatWaterThreshold(option.safeMinimum)} – ${formatWaterThreshold(option.safeMaximum)} ${option.unit}`
                                : option.hint}
                              {isInventoryStock && selectedInventoryItem
                                ? ` Barang terpilih: ${selectedInventoryItem.name}. Stok saat ini ${selectedInventoryItem.currentStock} ${selectedInventoryItem.unit}.`
                                : ""}
                              {isClockSchedule && !condition.scheduleType ? ` Pemicu berjalan setiap hari pada pukul ${condition.value} WIB. Untuk hari tertentu, tambahkan indikator Hari dan hubungkan dengan DAN.` : ""}
                              {isLegacyClockSchedule && scheduleType === "INTERVAL_DAYS" ? ` Jadwal berulang setiap ${condition.upperValue || "3"} hari, dihitung sejak tanggal jadwal dibuat, pada pukul ${condition.value} WIB.` : ""}
                              {isLegacyClockSchedule && scheduleType === "WEEKLY" ? ` Jadwal berjalan setiap hari ${["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][Number(condition.upperValue || "1")]} pukul ${condition.value} WIB.` : ""}
                              {isLegacyClockSchedule && scheduleType === "DAILY" ? ` Jadwal berjalan setiap hari pukul ${condition.value} WIB.` : ""}
                              {isLegacyClockSchedule && scheduleType === "MONTHLY" ? ` Jadwal berjalan setiap tanggal ${condition.upperValue || "1"} setiap bulan pukul ${condition.value} WIB. Jika tanggal tersebut tidak ada pada suatu bulan, jadwal dilewati pada bulan itu.` : ""}
                              {option.kind === "day" ? " Contoh: Hari = Senin berarti pemicu diperiksa pada hari Senin." : ""}
                            </span>
                          </p>
                        )}

                      </div>

                      {conditionIndex < group.conditions.length - 1 && (
                        <div className="flex items-center justify-center py-1">
                          <div className="flex rounded-md border border-slate-200 bg-white p-2">
                            {(["AND", "OR"] as const).map((logic) => (
                              <button
                                key={logic}
                                type="button"
                                onClick={() => updateGroup(group.id, { logicOperator: logic })}
                                className={`rounded border-solid px-4 py-1.5 text-[8px] font-bold transition ${group.logicOperator === logic
                                  ? "bg-blue-700 text-white"
                                  : "text-slate-600 hover:bg-slate-100"
                                  }`}
                              >
                                {logic === "AND" ? "DAN" : "ATAU"}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex justify-start">
                <button
                  type="button"
                  onClick={() => addCondition(group.id)}
                  disabled={indicatorOptions.length === 0}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-[11px] font-semibold text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus size={13} /> Tambah Indikator
                </button>
              </div>

              {groups.length > 1 && (
                <button
                  type="button"
                  onClick={() => setGroups((current) => current.filter((item) => item.id !== group.id))}
                  className="mt-3 text-[11px] font-semibold text-red-600"
                >
                  Hapus Grup {groupIndex + 1}
                </button>
              )}
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] text-slate-600">
              Logika Antar Grup
              <div className="flex rounded-md border bg-slate-100 p-0.5">
                {(["AND", "OR"] as const).map((logic) => (
                  <button
                    key={logic}
                    type="button"
                    onClick={() => setLogicBetweenGroups(logic)}
                    className={`p-1 rounded px-3 py-1.5 font-bold ${logicBetweenGroups === logic ? "bg-blue-700 text-white" : "text-slate-600"}`}
                  >
                    {logic === "AND" ? "DAN" : "ATAU"}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={addGroup}
              disabled={groups.length >= 10 || indicatorOptions.length === 0}
              className="inline-flex items-center gap-1 rounded-md border border-dashed border-blue-400 bg-white px-3 py-2 text-[11px] font-semibold text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ListPlus size={14} /> Tambah Grup Parameter
            </button>
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-[11px] leading-5 text-blue-900">
            <strong>Contoh konfigurasi:</strong> pilih parameter kualitas air dan tentukan batas sesuai kondisi kolam. Untuk jadwal feeder, pilih indikator Waktu lalu tentukan pola pengulangan (interval hari, mingguan, harian, atau bulanan) beserta jam pemicunya. Scheduler memeriksa pemicu setiap menit.
          </div>

          {!pondId && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
              Pemicu persediaan berlaku untuk seluruh tambak. Untuk menambahkan indikator sensor kualitas air atau feeder, pilih kolam yang memiliki perangkat aktif.
            </p>
          )}
          {pondId && activeSensors.length === 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
              Tidak ada perangkat sensor kualitas air yang aktif pada kolam ini. Indikator pH, suhu, dan TDS hanya ditampilkan jika sensor aktif sudah ditautkan ke kolam ini. Indikator Waktu tetap tersedia.
            </p>
          )}
          {pondId && activeFeeders.length === 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
              Tidak ada Auto-Feeder yang aktif pada kolam ini. Indikator sisa pakan dan pelaksana otomatis tidak tersedia.
            </p>
          )}
          {pondId && hasOfflineActiveDevices && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
              Perangkat yang berstatus aktif tetap tersedia sebagai indikator meskipun sedang offline. Pastikan perangkat kembali mengirim heartbeat dan telemetry agar pemicu sensor dapat dievaluasi menggunakan data terbaru.
            </p>
          )}
        </section>

        <section className="space-y-2">
          <label className={labelClass}>
            Catatan / Instruksi Prosedur Standar <span className="text-red-500">*</span>
          </label>
          <textarea
            rows={3}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="Tuliskan tindakan yang harus dilakukan ketika pengingat aktif..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-[13px] outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            required
          />
        </section>

        <section className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <label>
              <span className={labelClass}>Pelaksana Tugas / Dikerjakan Oleh <span className="text-red-500">*</span></span>
              <SmartDropdown
                value={hasInventoryStockIndicator ? "MANUAL" : actionMode}
                onChange={(value) =>
                  setActionMode(value as "MANUAL" | "AUTOMATIC")
                }
                options={hasInventoryStockIndicator
                  ? [{ value: "MANUAL", label: "Pengelola Tambak" }]
                  : [
                    { value: "MANUAL", label: "Pengelola Tambak" },
                    { value: "AUTOMATIC", label: "Auto-Feeder (Otomatis)" },
                  ]}
                disabled={hasInventoryStockIndicator}
                placeholder="Pilih pelaksana tugas"
                ariaLabel="Pelaksana tugas"
              />
            </label>

            <label>
              <span className={labelClass}>Jumlah Iterasi Pelaksanaan <span className="text-red-500">*</span></span>
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={plannedIterationCount}
                  onChange={(event) => setPlannedIterationCount(event.target.value)}
                  className={`${inputClass} pr-24`}
                  required
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-600">Kali Siklus</span>
              </div>
            </label>
          </div>

          {actionMode === "MANUAL" && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
              <label className="block">
                <span className={labelClass}>Pilih Pengelola Tambak yang Ditugaskan <span className="text-red-500">*</span></span>
                <SmartDropdown
                  value={assignedToId}
                  onChange={setAssignedToId}
                  options={assignableUsers.map((user) => ({
                    value: user.id,
                    label: `${user.name}`,
                  }))}
                  placeholder="Cari dan pilih akun Pengelola Tambak"
                  required
                  ariaLabel="Pengelola Tambak yang ditugaskan"
                />
                <span className="mt-1 block text-[10px] leading-relaxed text-slate-600">
                  Tugas akan ditetapkan kepada Pengelola yang dipilih. {hasInventoryStockIndicator
                    ? "Untuk pemicu stok, notifikasi tetap dikirim ke seluruh akun Pengelola karena stok berlaku bersama untuk seluruh tambak."
                    : "Notifikasi pengingat akan dikirim kepada Pengelola yang dipilih ketika kondisi pemicu terpenuhi."}
                </span>
              </label>
              {assignableUsers.length === 0 && (
                <p className="mt-2 text-[11px] text-amber-700">
                  Belum ada akun Pengelola yang aktif. Buat atau aktifkan akun melalui FR-5 terlebih dahulu.
                </p>
              )}
            </div>
          )}

          {actionMode === "AUTOMATIC" && (
            <div className="grid gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3 md:grid-cols-2">
              <label className="md:col-span-2">
                <span className={labelClass}>Perangkat Auto-Feeder <span className="text-red-500">*</span></span>
                <SmartDropdown
                  value={feederDeviceId}
                  onChange={setFeederDeviceId}
                  options={activeFeeders.map((device) => ({
                    value: device.id,
                    label: `${device.name} (${device.deviceCode})${device.isOnline ? " · Online" : " · Offline"}`,
                  }))}
                  placeholder="Pilih Auto-Feeder"
                  required
                  ariaLabel="Perangkat Auto-Feeder"
                />
              </label>
              <p className="md:col-span-2 text-[11px] leading-relaxed text-blue-800">
                Sistem hanya mengirim satu instruksi throw kepada motor feeder. Sebelum perintah dikirim, sistem memeriksa telemetry persentase sisa pakan. Perintah hanya dijalankan jika data terbaru menunjukkan sisa pakan lebih dari 10%. Tidak ada pengurangan stok persediaan otomatis.
              </p>
            </div>
          )}
        </section>
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">3</span>
            <Package size={17} /> Pengeluaran & Pemasukan Barang
          </h2>
          <div className={cardClass}>
            {inventoryActions.map((action) => {
              const selectedItem = inventoryItems.find((item) => item.id === action.itemId);
              return (
                <div
                  key={action.id}
                  className="mb-3 grid gap-2 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-[1fr_1.35fr_0.55fr_0.75fr_auto] md:items-end"
                >
                  <label>
                    <span className={labelClass}>Jenis Alokasi</span>
                    <SmartDropdown
                      value={action.direction}
                      disabled={actionMode !== "MANUAL"}
                      onChange={(value) =>
                        setInventoryActions((current) =>
                          current.map((row) =>
                            row.id === action.id
                              ? { ...row, direction: value as "IN" | "OUT" }
                              : row
                          )
                        )
                      }
                      options={[
                        { value: "OUT", label: "Pengeluaran (Pemakaian)" },
                        { value: "IN", label: "Pemasukan" },
                      ]}
                      placeholder="Pilih alokasi"
                      ariaLabel="Jenis alokasi"
                    />
                  </label>

                  <label>
                    <span className={labelClass}>Nama Barang</span>
                    <SmartDropdown
                      value={action.itemId}
                      disabled={actionMode !== "MANUAL"}
                      onChange={(value) =>
                        setInventoryActions((current) =>
                          current.map((row) =>
                            row.id === action.id ? { ...row, itemId: value } : row
                          )
                        )
                      }
                      options={inventoryItems.map((item) => ({
                        value: item.id,
                        label: item.name,
                      }))}
                      placeholder="Pilih barang"
                      ariaLabel="Nama barang"
                    />
                  </label>

                  <label>
                    <span className={labelClass}>Satuan</span>
                    <input
                      className={inputClass}
                      value={selectedItem?.unit ?? "Otomatis"}
                      readOnly
                      aria-readonly="true"
                      tabIndex={-1}
                      disabled={actionMode !== "MANUAL"}
                    />
                  </label>

                  <label>
                    <span className={labelClass}>Jumlah</span>
                    <input
                      type="number"
                      min="0.001"
                      step="0.001"
                      className={inputClass}
                      value={action.quantity}
                      disabled={actionMode !== "MANUAL"}
                      onChange={(event) => setInventoryActions((current) => current.map((row) => row.id === action.id ? { ...row, quantity: event.target.value } : row))}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setInventoryActions((current) => current.filter((row) => row.id !== action.id))}
                    className="h-10 rounded-lg border border-slate-200 px-3 text-slate-500 hover:text-red-600"
                    aria-label="Hapus alokasi"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              disabled={actionMode !== "MANUAL"}
              onClick={() => setInventoryActions((current) => [...current, newAction()])}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-[11px] font-semibold text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus size={13} /> Tambah Barang
            </button>
            <p className="mt-2 text-[10px] text-slate-500">
              Nama barang dan satuannya diambil dari master persediaan FR-6. Stok tidak berubah ketika aturan dibuat. Auto-Feeder hanya menerima instruksi satu kali throw setelah persentase sisa pakan tervalidasi lebih dari 10%; tidak ada pengurangan stok otomatis.
            </p>
            {inventoryItems.length === 0 && (
              <p className="mt-2 text-[11px] text-amber-700">Belum ada barang aktif pada FR-6. Tambahkan master barang terlebih dahulu.</p>
            )}
          </div>
        </section>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 z-30 mt-8 border-t border-slate-300 bg-white/95 px-4 py-3 shadow-[0_-4px_14px_rgba(15,23,42,0.05)] backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/reminders")}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-slate-500 hover:bg-slate-100"
          >
            <ArrowLeft size={15} /> Batal
          </button>
          <button
            type="submit"
            disabled={saving || ponds.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            <Save size={15} /> {saving ? "Menyimpan..." : initialRule ? "Simpan Perubahan" : "Simpan Jadwal & Pengingat"}
          </button>
        </div>
      </div>
    </form>
  );
}
