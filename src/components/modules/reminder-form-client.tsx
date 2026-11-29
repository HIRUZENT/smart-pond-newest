"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  Info,
  Layers3,
} from "lucide-react";

type PondOption = { id: string; name: string };
type UserOption = { id: string; name: string; role: string };
type DeviceOption = {
  id: string;
  name: string;
  deviceCode: string;
  type: "SENSOR" | "FEEDER";
  pondId: string;
  pond: { name: string };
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
};

type Indicator =
  | { kind: "WATER_QUALITY"; parameter: "PH" | "TEMPERATURE" | "TDS" }
  | { kind: "DEVICE_TELEMETRY"; deviceId: string };

type ConditionDraft = {
  id: string;
  indicator: Indicator;
  metricKey: string;
  operator: string;
  value: string;
  upperValue: string;
  unit: string;
};

type ConditionGroupDraft = {
  id: string;
  logicOperator: "AND" | "OR";
  conditions: ConditionDraft[];
};

type InventoryActionDraft = {
  id: string;
  direction: "IN" | "OUT";
  itemId: string;
  quantity: string;
};

const inputClass =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "mb-1.5 block text-[12px] font-bold text-slate-800";
const cardClass = "rounded-xl border border-slate-300 bg-[#f7f6f5] p-4 sm:p-5";

function uid() {
  return crypto.randomUUID();
}

function newCondition(): ConditionDraft {
  return {
    id: uid(),
    indicator: { kind: "WATER_QUALITY", parameter: "TDS" },
    metricKey: "",
    operator: "GT",
    value: "",
    upperValue: "",
    unit: "mg/L",
  };
}

function newGroup(): ConditionGroupDraft {
  return {
    id: uid(),
    logicOperator: "AND",
    conditions: [newCondition()],
  };
}

function newInventoryAction(): InventoryActionDraft {
  return { id: uid(), direction: "OUT", itemId: "", quantity: "" };
}

function defaultUnit(parameter: "PH" | "TEMPERATURE" | "TDS") {
  if (parameter === "PH") return "pH";
  if (parameter === "TEMPERATURE") return "°C";
  return "mg/L";
}

const operatorOptions = [
  { value: "GT", label: "> (Lebih besar dari)" },
  { value: "GTE", label: "≥ (Lebih besar atau sama dengan)" },
  { value: "LT", label: "< (Kurang dari)" },
  { value: "LTE", label: "≤ (Kurang dari atau sama dengan)" },
  { value: "EQ", label: "= (Sama dengan)" },
  { value: "NEQ", label: "≠ (Tidak sama dengan)" },
  { value: "BETWEEN", label: "Antara rentang" },
  { value: "OUTSIDE_RANGE", label: "Di luar rentang" },
];

export default function ReminderFormClient({
  ponds,
  users,
  devices,
  inventoryItems,
}: Props) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [pondId, setPondId] = useState("");
  const [groups, setGroups] = useState<ConditionGroupDraft[]>([newGroup()]);
  const [logicBetweenGroups, setLogicBetweenGroups] = useState<"AND" | "OR">("AND");
  const [instruction, setInstruction] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [plannedIterationCount, setPlannedIterationCount] = useState("1");
  const [inventoryActions, setInventoryActions] = useState<InventoryActionDraft[]>([
    newInventoryAction(),
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const pondDevices = useMemo(
    () => devices.filter((device) => !pondId || device.pondId === pondId),
    [devices, pondId],
  );

  function updateCondition(
    groupId: string,
    conditionId: string,
    patch: Partial<ConditionDraft>,
  ) {
    setGroups((current) =>
      current.map((group) =>
        group.id !== groupId
          ? group
          : {
              ...group,
              conditions: group.conditions.map((condition) =>
                condition.id === conditionId
                  ? { ...condition, ...patch }
                  : condition,
              ),
            },
      ),
    );
  }

  function updateIndicator(
    groupId: string,
    conditionId: string,
    value: string,
  ) {
    if (value.startsWith("water:")) {
      const parameter = value.slice(6) as "PH" | "TEMPERATURE" | "TDS";
      updateCondition(groupId, conditionId, {
        indicator: { kind: "WATER_QUALITY", parameter },
        metricKey: "",
        unit: defaultUnit(parameter),
      });
      return;
    }

    const deviceId = value.slice(7);
    updateCondition(groupId, conditionId, {
      indicator: { kind: "DEVICE_TELEMETRY", deviceId },
      metricKey: "",
      unit: "",
    });
  }

  function addCondition(groupId: string) {
    setGroups((current) =>
      current.map((group) =>
        group.id === groupId
          ? { ...group, conditions: [...group.conditions, newCondition()] }
          : group,
      ),
    );
  }

  function removeCondition(groupId: string, conditionId: string) {
    setGroups((current) =>
      current.map((group) =>
        group.id === groupId
          ? {
              ...group,
              conditions:
                group.conditions.length === 1
                  ? group.conditions
                  : group.conditions.filter((condition) => condition.id !== conditionId),
            }
          : group,
      ),
    );
  }

  function addGroup() {
    setGroups((current) => [...current, newGroup()]);
  }

  function removeGroup(groupId: string) {
    setGroups((current) =>
      current.length === 1 ? current : current.filter((group) => group.id !== groupId),
    );
  }

  function updateInventoryAction(
    id: string,
    patch: Partial<InventoryActionDraft>,
  ) {
    setInventoryActions((current) =>
      current.map((action) => (action.id === id ? { ...action, ...patch } : action)),
    );
  }

  function addInventoryAction() {
    setInventoryActions((current) => [...current, newInventoryAction()]);
  }

  function removeInventoryAction(id: string) {
    setInventoryActions((current) => current.filter((action) => action.id !== id));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!name.trim()) return setError("Nama jadwal/pengingat wajib diisi.");
    if (!pondId) return setError("Kolam sasaran wajib dipilih.");
    if (!assignedToId) return setError("Pelaksana tugas wajib dipilih.");

    const iterationCount = Number(plannedIterationCount);
    if (!Number.isInteger(iterationCount) || iterationCount < 1) {
      return setError("Jumlah iterasi minimal 1.");
    }

    for (const [groupIndex, group] of groups.entries()) {
      if (group.conditions.length === 0) {
        return setError(`Grup ${groupIndex + 1} minimal memiliki satu indikator.`);
      }

      for (const [conditionIndex, condition] of group.conditions.entries()) {
        if (condition.indicator.kind === "DEVICE_TELEMETRY") {
          if (!condition.indicator.deviceId || !condition.metricKey.trim()) {
            return setError(
              `Indikator ${conditionIndex + 1} pada Grup ${groupIndex + 1}: perangkat dan metric key wajib diisi.`,
            );
          }
        }

        if (condition.value === "" || !Number.isFinite(Number(condition.value))) {
          return setError(
            `Nilai ambang indikator ${conditionIndex + 1} pada Grup ${groupIndex + 1} tidak valid.`,
          );
        }

        if (
          ["BETWEEN", "OUTSIDE_RANGE"].includes(condition.operator) &&
          (condition.upperValue === "" || !Number.isFinite(Number(condition.upperValue)))
        ) {
          return setError("Batas nilai kedua wajib diisi untuk operator rentang.");
        }
      }
    }

    const validInventoryActions = inventoryActions.filter(
      (action) => action.itemId || action.quantity,
    );
    for (const action of validInventoryActions) {
      if (!action.itemId || !action.quantity || !Number.isFinite(Number(action.quantity)) || Number(action.quantity) <= 0) {
        return setError("Setiap alokasi barang harus memiliki barang dan jumlah lebih dari 0.");
      }
    }

    const payload = {
      name: name.trim(),
      triggerType: "DEVICE_METRIC",
      pondId,
      actionMode: "MANUAL",
      instruction: instruction.trim() || null,
      assignedToId,
      plannedIterationCount: iterationCount,
      logicBetweenGroups,
      conditionGroups: groups.map((group, groupIndex) => ({
        label: `Grup ${groupIndex + 1}`,
        groupOrder: groupIndex + 1,
        logicOperator: group.logicOperator,
        conditions: group.conditions.map((condition) => ({
          source: condition.indicator.kind,
          parameter:
            condition.indicator.kind === "WATER_QUALITY"
              ? condition.indicator.parameter
              : null,
          deviceId:
            condition.indicator.kind === "DEVICE_TELEMETRY"
              ? condition.indicator.deviceId
              : null,
          metricKey:
            condition.indicator.kind === "WATER_QUALITY"
              ? condition.indicator.parameter
              : condition.metricKey.trim(),
          operator: condition.operator,
          value: Number(condition.value),
          upperValue: condition.upperValue === "" ? null : Number(condition.upperValue),
          unit: condition.unit.trim() || null,
        })),
      })),
      inventoryActions: validInventoryActions.map((action) => ({
        direction: action.direction,
        itemId: action.itemId,
        quantity: Number(action.quantity),
      })),
    };

    setSaving(true);
    try {
      const response = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.message || "Gagal menyimpan jadwal & pengingat.");
      }

      router.push("/reminders");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan jadwal & pengingat.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="min-h-[calc(100vh-7rem)] pb-24">
      <div className="mx-auto w-full max-w-[1180px] space-y-6">
        <section className="space-y-2">
          <label className={labelClass}>
            Nama Jadwal / Pengingat <span className="text-red-500">*</span>
          </label>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Penggantian Air Darurat TDS Kolam 1"
            className={inputClass}
            required
          />
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">1</span>
            Pilih Kolam Sasaran
          </h2>
          <div className="max-w-[320px]">
            <label className={labelClass}>Kolam <span className="text-red-500">*</span></label>
            <select
              className={inputClass}
              value={pondId}
              onChange={(event) => {
                setPondId(event.target.value);
                setGroups((current) =>
                  current.map((group) => ({
                    ...group,
                    conditions: group.conditions.map((condition) =>
                      condition.indicator.kind === "DEVICE_TELEMETRY"
                        ? {
                            ...condition,
                            indicator: { kind: "DEVICE_TELEMETRY", deviceId: "" },
                          }
                        : condition,
                    ),
                  })),
                );
              }}
              required
            >
              <option value="">Pilih Kolam</option>
              {ponds.map((pond) => <option key={pond.id} value={pond.id}>{pond.name}</option>)}
            </select>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">2</span>
            Konfigurasi Trigger
          </h2>

          {groups.map((group, groupIndex) => (
            <div key={group.id} className={cardClass}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 pb-3">
                <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-800">
                  <span className="rounded bg-blue-700 px-2 py-1 text-[10px] text-white">Grup {groupIndex + 1}</span>
                  Kondisi Parameter Sensor &amp; Alat IoT
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] text-slate-600">
                    <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Perangkat terdaftar
                  </span>
                  {groups.length > 1 && (
                    <button type="button" onClick={() => removeGroup(group.id)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" title="Hapus grup">
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {group.conditions.map((condition, conditionIndex) => (
                  <div key={condition.id}>
                    <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-300 bg-white p-3 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_auto]">
                      <div>
                        <label className={labelClass}>Indikator Parameter <span className="text-red-500">*</span></label>
                        <select
                          className={inputClass}
                          value={
                            condition.indicator.kind === "WATER_QUALITY"
                              ? `water:${condition.indicator.parameter}`
                              : `device:${condition.indicator.deviceId}`
                          }
                          onChange={(event) => updateIndicator(group.id, condition.id, event.target.value)}
                        >
                          <optgroup label="Sensor Kualitas Air">
                            <option value="water:PH">pH Air</option>
                            <option value="water:TEMPERATURE">Suhu Air</option>
                            <option value="water:TDS">TDS (Total Dissolved Solids)</option>
                          </optgroup>
                          <optgroup label="Perangkat IoT">
                            {pondDevices.map((device) => (
                              <option key={device.id} value={`device:${device.id}`}>
                                {device.name} ({device.deviceCode})
                              </option>
                            ))}
                          </optgroup>
                        </select>
                        {condition.indicator.kind === "DEVICE_TELEMETRY" && (
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <input
                              className={inputClass}
                              value={condition.metricKey}
                              onChange={(event) => updateCondition(group.id, condition.id, { metricKey: event.target.value })}
                              placeholder="Metric key, contoh: hopper_remaining"
                              aria-label="Metric key perangkat"
                            />
                            <input
                              className={inputClass}
                              value={condition.unit}
                              onChange={(event) => updateCondition(group.id, condition.id, { unit: event.target.value })}
                              placeholder="Satuan"
                              aria-label="Satuan metric"
                            />
                          </div>
                        )}
                        {condition.indicator.kind === "WATER_QUALITY" && (
                          <p className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-500">
                            <Info size={12} />
                            Parameter dibaca dari data monitoring kualitas air.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className={labelClass}>Operator <span className="text-red-500">*</span></label>
                        <select
                          className={inputClass}
                          value={condition.operator}
                          onChange={(event) => updateCondition(group.id, condition.id, { operator: event.target.value })}
                        >
                          {operatorOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      </div>

                      <div>
                        <label className={labelClass}>Nilai Ambang Batas <span className="text-red-500">*</span></label>
                        <div className="relative">
                          <input
                            type="number"
                            step="any"
                            className={`${inputClass} pr-16`}
                            value={condition.value}
                            onChange={(event) => updateCondition(group.id, condition.id, { value: event.target.value })}
                            placeholder="Nilai"
                            required
                          />
                          {condition.indicator.kind === "WATER_QUALITY" && (
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-600">
                              {condition.unit}
                            </span>
                          )}
                        </div>
                        {["BETWEEN", "OUTSIDE_RANGE"].includes(condition.operator) && (
                          <input
                            type="number"
                            step="any"
                            className={`${inputClass} mt-2`}
                            value={condition.upperValue}
                            onChange={(event) => updateCondition(group.id, condition.id, { upperValue: event.target.value })}
                            placeholder="Nilai batas kedua"
                            required
                          />
                        )}
                      </div>

                      <div className="flex items-end justify-end">
                        <button
                          type="button"
                          disabled={group.conditions.length === 1}
                          onClick={() => removeCondition(group.id, condition.id)}
                          className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
                          title="Hapus indikator"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    {conditionIndex < group.conditions.length - 1 && (
                      <div className="flex justify-center py-2">
                        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1">
                          <button
                            type="button"
                            onClick={() => setGroups((current) => current.map((item) => item.id === group.id ? { ...item, logicOperator: "AND" } : item))}
                            className={`rounded-md px-3 py-1 text-[10px] font-bold ${group.logicOperator === "AND" ? "bg-blue-700 text-white" : "text-slate-600"}`}
                          >DAN</button>
                          <button
                            type="button"
                            onClick={() => setGroups((current) => current.map((item) => item.id === group.id ? { ...item, logicOperator: "OR" } : item))}
                            className={`rounded-md px-3 py-1 text-[10px] font-bold ${group.logicOperator === "OR" ? "bg-blue-700 text-white" : "text-slate-600"}`}
                          >ATAU</button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button type="button" onClick={() => addCondition(group.id)} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-[11px] font-medium text-blue-700 hover:bg-blue-50">
                <Plus size={13} /> Tambah Indikator
              </button>
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2 text-[11px] text-slate-600">
              Logika Antar Grup:
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1">
                <button type="button" onClick={() => setLogicBetweenGroups("AND")} className={`rounded-md px-3 py-1 text-[10px] font-bold ${logicBetweenGroups === "AND" ? "bg-blue-700 text-white" : "text-slate-600"}`}>DAN</button>
                <button type="button" onClick={() => setLogicBetweenGroups("OR")} className={`rounded-md px-3 py-1 text-[10px] font-bold ${logicBetweenGroups === "OR" ? "bg-blue-700 text-white" : "text-slate-600"}`}>ATAU</button>
              </div>
            </div>
            <button type="button" onClick={addGroup} className="inline-flex h-9 items-center gap-2 rounded-lg border border-dashed border-blue-500 bg-white px-3 text-[11px] font-semibold text-blue-700 hover:bg-blue-50">
              <Layers3 size={14} /> Tambah Grup Parameter
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <label className="block text-[12px] font-semibold text-slate-800">
            Catatan / Instruksi Prosedur Standar <span className="text-red-500">*</span>
          </label>
          <textarea
            rows={3}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="Tuliskan prosedur standar yang harus dilakukan ketika kondisi trigger terpenuhi..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-[13px] leading-relaxed outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            required
          />
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>Pelaksana Tugas / Dikerjakan Oleh <span className="text-red-500">*</span></label>
            <select className={inputClass} value={assignedToId} onChange={(event) => setAssignedToId(event.target.value)} required>
              <option value="">Pilih pelaksana tugas</option>
              {users.map((user) => <option key={user.id} value={user.id}>{user.name} ({user.role})</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Jumlah Iterasi Pelaksanaan <span className="text-red-500">*</span></label>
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
              <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded border border-slate-300 bg-slate-100 px-2 py-1 text-[10px] text-slate-600">Kali Siklus</span>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">3</span>
            Pengeluaran &amp; Pemasukan Barang
          </h2>
          <div className={cardClass}>
            <div className="space-y-3">
              {inventoryActions.map((action) => {
                const selectedItem = inventoryItems.find((item) => item.id === action.itemId);
                return (
                  <div key={action.id} className="grid grid-cols-1 items-end gap-3 rounded-lg border border-slate-300 bg-white p-3 md:grid-cols-[1.2fr_1.3fr_0.55fr_0.65fr_auto]">
                    <div>
                      <label className={labelClass}>Jenis Alokasi</label>
                      <select className={inputClass} value={action.direction} onChange={(event) => updateInventoryAction(action.id, { direction: event.target.value as "IN" | "OUT" })}>
                        <option value="OUT">Pengeluaran (Pemakaian)</option>
                        <option value="IN">Pemasukan</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Nama Barang</label>
                      <select className={inputClass} value={action.itemId} onChange={(event) => updateInventoryAction(action.id, { itemId: event.target.value })}>
                        <option value="">Pilih Barang</option>
                        {inventoryItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Satuan</label>
                      <div className="flex h-10 items-center px-1 text-[11px] text-slate-600">{selectedItem?.unit ?? "—"}</div>
                    </div>
                    <div>
                      <label className={labelClass}>Jumlah</label>
                      <input type="number" min="0.001" step="any" className={inputClass} value={action.quantity} onChange={(event) => updateInventoryAction(action.id, { quantity: event.target.value })} placeholder="0" />
                    </div>
                    <button type="button" onClick={() => removeInventoryAction(action.id)} className="mb-1 rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" title="Hapus alokasi barang">
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={addInventoryAction} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-[11px] font-medium text-blue-700 hover:bg-blue-50">
              <Plus size={13} /> Tambah Barang
            </button>
          </div>
        </section>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
            {error}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 z-30 border-t border-slate-300 bg-white/95 px-4 py-3 shadow-[0_-4px_14px_rgba(15,23,42,0.05)] backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3">
          <button type="button" onClick={() => router.push("/reminders")} disabled={saving} className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-[12px] text-slate-500 hover:bg-slate-100 disabled:opacity-50">
            <ArrowLeft size={15} /> Batal
          </button>
          <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-5 text-[12px] font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">
            <Save size={15} /> {saving ? "Menyimpan..." : "Simpan Jadwal & Pengingat"}
          </button>
        </div>
      </div>
    </form>
  );
}
