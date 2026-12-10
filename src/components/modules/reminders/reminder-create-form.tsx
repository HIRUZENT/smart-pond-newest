"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { notifyApp } from "@/lib/app-toast";
import {
    ArrowLeft,
    Check,
    ChevronDown,
    CirclePlus,
    Info,
    Trash2,
} from "lucide-react";

type PondOption = {
    id: string;
    name: string;
};

type UserOption = {
    id: string;
    name: string;
    email: string;
    role: "ADMIN" | "PENGELOLA";
};

type InventoryOption = {
    id: string;
    name: string;
    currentStock: number;
    minimumStock: number;
    unit?: string;
};

type DeviceOption = {
    id: string;
    name: string;
    type: string;
    pondId: string | null;
};

type ReminderCreateFormProps = {
    ponds: PondOption[];
    users: UserOption[];
    inventoryItems: InventoryOption[];
    devices: DeviceOption[];
};

type LogicOperator = "AND" | "OR";
type ThresholdOperator = "GT" | "GTE" | "LT" | "LTE" | "EQ";
type ConditionSource = "WATER_QUALITY" | "DEVICE_METRIC";

type ParameterOption = {
    value: string;
    label: string;
    source: ConditionSource;
    parameter?: "PH" | "TEMPERATURE" | "TDS";
    metricKey?: string;
    unit: string;
    helperText: string;
};

type FormCondition = {
    id: string;
    source: ConditionSource;
    parameter?: "PH" | "TEMPERATURE" | "TDS";
    metricKey?: string;
    deviceId?: string | null;
    operator: ThresholdOperator;
    thresholdValue: string;
    thresholdUnit: string;
    note?: string;
};

type FormConditionGroup = {
    id: string;
    label: string;
    logicOperator: LogicOperator;
    conditions: FormCondition[];
};

type FormInventoryItem = {
    id: string;
    allocationType: "OUT";
    inventoryItemId: string;
    unit: string;
    quantity: string;
};

const PARAMETER_OPTIONS: ParameterOption[] = [
    {
        value: "TDS",
        label: "TDS (Total Dissolved Solids)",
        source: "WATER_QUALITY",
        parameter: "TDS",
        unit: "mg/L",
        helperText: "Rentang aman TDS: 0 - 50 mg/L",
    },
    {
        value: "PH",
        label: "pH Air",
        source: "WATER_QUALITY",
        parameter: "PH",
        unit: "pH",
        helperText: "Rentang aman pH: 6.5 - 8.5",
    },
    {
        value: "TEMPERATURE",
        label: "Suhu Air",
        source: "WATER_QUALITY",
        parameter: "TEMPERATURE",
        unit: "°C",
        helperText: "Rentang aman suhu: 26 - 32°C",
    },
    {
        value: "FEEDER_STOCK",
        label: "Jumlah Sisa Pakan Feeder",
        source: "DEVICE_METRIC",
        metricKey: "remaining_feed_kg",
        unit: "kg",
        helperText: "Ambang sisa minimum hopper feeder berdasarkan data perangkat.",
    },
];

const OPERATOR_OPTIONS: {
    value: ThresholdOperator;
    label: string;
}[] = [
        { value: "GT", label: "> (Lebih besar dari)" },
        { value: "GTE", label: "≥ (Lebih besar / sama dengan)" },
        { value: "LT", label: "< (Kurang dari)" },
        { value: "LTE", label: "≤ (Kurang dari / sama dengan)" },
        { value: "EQ", label: "= (Sama dengan)" },
    ];

function uid(prefix: string) {
    return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function createDefaultCondition(): FormCondition {
    const defaultParam = PARAMETER_OPTIONS[0];
    return {
        id: uid("condition"),
        source: defaultParam.source,
        parameter: defaultParam.parameter,
        metricKey: defaultParam.metricKey,
        deviceId: null,
        operator: "GT",
        thresholdValue: "",
        thresholdUnit: defaultParam.unit,
        note: "",
    };
}

function createDefaultGroup(index: number): FormConditionGroup {
    return {
        id: uid("group"),
        label: `Grup ${index}`,
        logicOperator: "AND",
        conditions: [createDefaultCondition()],
    };
}

function createDefaultInventoryItem(): FormInventoryItem {
    return {
        id: uid("inventory"),
        allocationType: "OUT",
        inventoryItemId: "",
        unit: "",
        quantity: "",
    };
}

export default function ReminderCreateForm({
    ponds,
    users,
    inventoryItems,
    devices,
}: ReminderCreateFormProps) {
    const router = useRouter();

    const [title, setTitle] = useState("Penggantian Air Darurat TDS Kolam 1");
    const [pondId, setPondId] = useState(ponds[0]?.id ?? "");
    const [notes, setNotes] = useState(
        "Kuras air dasar kolam sebanyak 30% menggunakan pipa pembuangan siphon, lalu isi kembali air tandon tawar hingga batas ketinggian 100 cm."
    );
    const [assigneeRole, setAssigneeRole] = useState<"PENGELOLA">("PENGELOLA");
    const [iterationCount, setIterationCount] = useState("1");
    const [iterationUnit] = useState<"CYCLE">("CYCLE");
    const [groupLogicOperator, setGroupLogicOperator] =
        useState<LogicOperator>("AND");
    const [conditionGroups, setConditionGroups] = useState<FormConditionGroup[]>([
        {
            id: uid("group"),
            label: "Grup 1",
            logicOperator: "AND",
            conditions: [
                {
                    id: uid("condition"),
                    source: "WATER_QUALITY",
                    parameter: "TDS",
                    metricKey: undefined,
                    deviceId: null,
                    operator: "GT",
                    thresholdValue: "50",
                    thresholdUnit: "mg/L",
                    note: "",
                },
                {
                    id: uid("condition"),
                    source: "DEVICE_METRIC",
                    parameter: undefined,
                    metricKey: "remaining_feed_kg",
                    deviceId:
                        devices.find((device) => device.type === "FEEDER" && device.pondId === pondId)
                            ?.id ?? null,
                    operator: "LT",
                    thresholdValue: "2.5",
                    thresholdUnit: "kg",
                    note: "",
                },
            ],
        },
    ]);

    const [inventoryLines, setInventoryLines] = useState<FormInventoryItem[]>([
        {
            id: uid("inventory"),
            allocationType: "OUT",
            inventoryItemId: inventoryItems[0]?.id ?? "",
            unit: inventoryItems[0]?.unit ?? "-",
            quantity: "300",
        },
    ]);

    const [submitting, setSubmitting] = useState(false);

    const feederOptions = useMemo(() => {
        if (!pondId) return [];
        return devices.filter(
            (device) => device.type === "FEEDER" && device.pondId === pondId
        );
    }, [devices, pondId]);

    const pondUsers = useMemo(() => {
        return users.filter((user) => user.role === "PENGELOLA");
    }, [users]);

    const updateConditionGroup = (
        groupId: string,
        updater: (group: FormConditionGroup) => FormConditionGroup
    ) => {
        setConditionGroups((prev) =>
            prev.map((group) => (group.id === groupId ? updater(group) : group))
        );
    };

    const handleParameterChange = (
        groupId: string,
        conditionId: string,
        selectedValue: string
    ) => {
        const option = PARAMETER_OPTIONS.find((item) => item.value === selectedValue);
        if (!option) return;

        updateConditionGroup(groupId, (group) => ({
            ...group,
            conditions: group.conditions.map((condition) =>
                condition.id === conditionId
                    ? {
                        ...condition,
                        source: option.source,
                        parameter: option.parameter,
                        metricKey: option.metricKey,
                        thresholdUnit: option.unit,
                        deviceId:
                            option.source === "DEVICE_METRIC"
                                ? feederOptions[0]?.id ?? null
                                : null,
                    }
                    : condition
            ),
        }));
    };

    const addConditionToGroup = (groupId: string) => {
        updateConditionGroup(groupId, (group) => ({
            ...group,
            conditions: [...group.conditions, createDefaultCondition()],
        }));
    };

    const removeConditionFromGroup = (groupId: string, conditionId: string) => {
        updateConditionGroup(groupId, (group) => {
            if (group.conditions.length <= 1) return group;
            return {
                ...group,
                conditions: group.conditions.filter(
                    (condition) => condition.id !== conditionId
                ),
            };
        });
    };

    const addGroup = () => {
        setConditionGroups((prev) => [...prev, createDefaultGroup(prev.length + 1)]);
    };

    const removeGroup = (groupId: string) => {
        setConditionGroups((prev) => {
            if (prev.length <= 1) return prev;
            return prev
                .filter((group) => group.id !== groupId)
                .map((group, index) => ({
                    ...group,
                    label: `Grup ${index + 1}`,
                }));
        });
    };

    const addInventoryLine = () => {
        setInventoryLines((prev) => [...prev, createDefaultInventoryItem()]);
    };

    const removeInventoryLine = (lineId: string) => {
        setInventoryLines((prev) => {
            if (prev.length <= 1) return prev;
            return prev.filter((item) => item.id !== lineId);
        });
    };

    const updateInventoryLine = (
        lineId: string,
        field: keyof FormInventoryItem,
        value: string
    ) => {
        setInventoryLines((prev) =>
            prev.map((line) => {
                if (line.id !== lineId) return line;

                // Jika barang diganti, perbarui satuannya otomatis
                if (field === "inventoryItemId") {
                    const selected = inventoryItems.find(
                        (item) => item.id === value
                    );

                    return {
                        ...line,
                        inventoryItemId: value,
                        unit: selected?.unit ?? "-",
                    };
                }

                return {
                    ...line,
                    [field]: value,
                };
            })
        );
    };

    const validateForm = () => {
        if (!title.trim()) {
            notifyApp({ type: "warning", title: "Data belum lengkap", message: "Nama Jadwal / Pengingat wajib diisi." });
            return false;
        }

        if (!pondId) {
            notifyApp({ type: "warning", title: "Data belum lengkap", message: "Kolam wajib dipilih." });
            return false;
        }

        if (!notes.trim()) {
            notifyApp({ type: "warning", title: "Data belum lengkap", message: "Catatan / Instruksi Prosedur Standar wajib diisi." });
            return false;
        }

        // if (!iterationCount || Number(iterationCount) <= 0) {
        //     notifyApp({ type: "warning", title: "Data belum valid", message: "Jumlah iterasi pelaksanaan harus lebih dari 0." });
        //     return false;
        // }

        for (const group of conditionGroups) {
            if (!group.conditions.length) {
                notifyApp({ type: "warning", title: "Konfigurasi trigger belum lengkap", message: `${group.label} minimal memiliki satu indikator.` });
                return false;
            }

            for (const condition of group.conditions) {
                if (!condition.operator) {
                    notifyApp({ type: "warning", title: "Data belum lengkap", message: "Operator kondisi wajib diisi." });
                    return false;
                }

                if (!condition.thresholdValue || Number.isNaN(Number(condition.thresholdValue))) {
                    notifyApp({ type: "warning", title: "Data belum valid", message: "Nilai ambang batas wajib berupa angka." });
                    return false;
                }

                if (condition.source === "DEVICE_METRIC" && !condition.deviceId) {
                    notifyApp({ type: "warning", title: "Data belum lengkap", message: "Perangkat feeder wajib dipilih untuk indikator berbasis perangkat." });
                    return false;
                }
            }
        }

        for (const line of inventoryLines) {
            if (!line.inventoryItemId) {
                notifyApp({ type: "warning", title: "Data belum lengkap", message: "Nama barang wajib dipilih." });
                return false;
            }

            if (!line.quantity || Number(line.quantity) <= 0) {
                notifyApp({ type: "warning", title: "Data belum valid", message: "Jumlah barang harus lebih dari 0." });
                return false;
            }
        }

        return true;
    };

    const buildPayload = () => {
        return {
            title: title.trim(),
            pondId,
            notes: notes.trim(),
            assigneeRole,
            iterationCount: Number(iterationCount),
            iterationUnit,
            groupLogicOperator,
            conditionGroups: conditionGroups.map((group, groupIndex) => ({
                label: group.label || null,
                groupOrder: groupIndex + 1,
                logicOperator: group.logicOperator,
                conditions: group.conditions.map((condition) => ({
                    source: condition.source,
                    parameter: condition.parameter,
                    metricKey: condition.metricKey ?? null,
                    deviceId: condition.deviceId ?? null,
                    operator: condition.operator,
                    thresholdValue: Number(condition.thresholdValue),
                    thresholdUnit: condition.thresholdUnit,
                    note: condition.note?.trim() || null,
                })),
            })),
            inventoryItems: inventoryLines.map((line) => ({
                allocationType: line.allocationType,
                inventoryItemId: line.inventoryItemId,
                quantity: Number(line.quantity),
                unit: line.unit,
            })),
        };
    };

    const handleSubmit = async () => {
        if (!validateForm()) return;

        try {
            setSubmitting(true);

            const payload = buildPayload();

            const response = await fetch("/api/reminders", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result?.message || "Gagal menyimpan pengingat.");
            }

            router.push("/reminders");
            router.refresh();
        } catch (error) {
            const message =
                error instanceof Error ? error.message : "Terjadi kesalahan.";
            notifyApp({ type: "error", title: "Pengingat gagal disimpan", message });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="pb-10">
            <div className="mb-6">
                <h1 className="text-[22px] font-bold text-slate-800">
                    Jadwal & Pengingat
                </h1>
            </div>

            <div className="space-y-6">
                {/* Nama Jadwal */}
                <section>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Nama Jadwal / Pengingat <span className="text-red-500">*</span>
                    </label>
                    <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="h-[48px] w-full rounded-xl border border-slate-300 px-4 text-sm outline-none transition focus:border-blue-500"
                        placeholder="Masukkan nama pengingat"
                    />
                </section>

                {/* Step 1 */}
                <section>
                    <div className="mb-4 flex items-center gap-2">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                            1
                        </div>
                        <h2 className="text-[18px] font-bold text-slate-800">
                            Pilih Kolam Sasaran
                        </h2>
                    </div>

                    <div className="max-w-[300px]">
                        <label className="mb-2 block text-sm font-medium text-slate-700">
                            Kolam <span className="text-red-500">*</span>
                        </label>

                        <div className="relative">
                            <select
                                value={pondId}
                                onChange={(e) => setPondId(e.target.value)}
                                disabled={ponds.length === 0}
                                className="h-[48px] w-full appearance-none rounded-xl border border-slate-300 bg-white px-4 pr-10 text-sm outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                            >
                                {ponds.length === 0 ? (
                                    <option value="">Belum ada kolam</option>
                                ) : (
                                    <>
                                        <option value="">Pilih kolam</option>
                                        {ponds.map((pond) => (
                                            <option key={pond.id} value={pond.id}>
                                                {pond.name}
                                            </option>
                                        ))}
                                    </>
                                )}
                            </select>

                            <ChevronDown
                                size={18}
                                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                        </div>

                        {ponds.length === 0 && (
                            <p className="mt-2 text-xs leading-relaxed text-amber-600">
                                Belum ada data kolam yang tersedia. Silakan tambahkan kolam
                                terlebih dahulu melalui menu Kelola Kolam sebelum membuat
                                pengingat.
                            </p>
                        )}
                    </div>
                </section>

                {/* Step 2 */}
                <section>
                    <div className="mb-4 flex items-center gap-2">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                            2
                        </div>
                        <h2 className="text-[18px] font-bold text-slate-800">
                            Konfigurasi Trigger
                        </h2>
                    </div>

                    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
                        {conditionGroups.map((group) => (
                            <div key={group.id} className="rounded-2xl border border-slate-200">
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                                    <div className="flex items-center gap-3">
                                        <span className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white">
                                            {group.label}
                                        </span>
                                        <h3 className="text-sm font-semibold text-slate-800">
                                            Kondisi Parameter Sensor & Alat IoT
                                        </h3>
                                    </div>

                                    <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                                        <span className="h-2 w-2 rounded-full bg-green-500" />
                                        Sensor Sinkron
                                    </div>
                                </div>

                                <div className="space-y-4 p-5">
                                    {group.conditions.map((condition, conditionIndex) => {
                                        const selectedParameter = PARAMETER_OPTIONS.find((item) => {
                                            if (condition.source === "WATER_QUALITY") {
                                                return item.parameter === condition.parameter;
                                            }
                                            return item.metricKey === condition.metricKey;
                                        });

                                        return (
                                            <div key={condition.id}>
                                                <div className="rounded-2xl border border-slate-200 p-4">
                                                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_0.8fr_0.8fr_40px]">
                                                        {/* Parameter */}
                                                        <div>
                                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                                Indikator Parameter{" "}
                                                                <span className="text-red-500">*</span>
                                                            </label>
                                                            <select
                                                                value={selectedParameter?.value ?? ""}
                                                                onChange={(e) =>
                                                                    handleParameterChange(
                                                                        group.id,
                                                                        condition.id,
                                                                        e.target.value
                                                                    )
                                                                }
                                                                className="h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-blue-500"
                                                            >
                                                                {PARAMETER_OPTIONS.map((option) => (
                                                                    <option key={option.value} value={option.value}>
                                                                        {option.label}
                                                                    </option>
                                                                ))}
                                                            </select>

                                                            {selectedParameter?.helperText && (
                                                                <div className="mt-2 flex items-start gap-2 text-xs text-slate-500">
                                                                    <Info size={14} className="mt-[1px] shrink-0 text-blue-500" />
                                                                    <span>{selectedParameter.helperText}</span>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* Operator */}
                                                        <div>
                                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                                Operator <span className="text-red-500">*</span>
                                                            </label>
                                                            <select
                                                                value={condition.operator}
                                                                onChange={(e) =>
                                                                    updateConditionGroup(group.id, (currentGroup) => ({
                                                                        ...currentGroup,
                                                                        conditions: currentGroup.conditions.map((item) =>
                                                                            item.id === condition.id
                                                                                ? {
                                                                                    ...item,
                                                                                    operator: e.target.value as ThresholdOperator,
                                                                                }
                                                                                : item
                                                                        ),
                                                                    }))
                                                                }
                                                                className="h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-blue-500"
                                                            >
                                                                {OPERATOR_OPTIONS.map((option) => (
                                                                    <option key={option.value} value={option.value}>
                                                                        {option.label}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>

                                                        {/* Nilai Ambang */}
                                                        <div>
                                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                                Nilai Ambang Batas{" "}
                                                                <span className="text-red-500">*</span>
                                                            </label>
                                                            <div className="flex h-[46px] rounded-xl border border-slate-300 focus-within:border-blue-500">
                                                                <input
                                                                    value={condition.thresholdValue}
                                                                    onChange={(e) =>
                                                                        updateConditionGroup(group.id, (currentGroup) => ({
                                                                            ...currentGroup,
                                                                            conditions: currentGroup.conditions.map((item) =>
                                                                                item.id === condition.id
                                                                                    ? {
                                                                                        ...item,
                                                                                        thresholdValue: e.target.value,
                                                                                    }
                                                                                    : item
                                                                            ),
                                                                        }))
                                                                    }
                                                                    className="w-full rounded-l-xl px-4 text-sm outline-none"
                                                                    placeholder="0"
                                                                />
                                                                <div className="flex min-w-[72px] items-center justify-center rounded-r-xl border-l border-slate-300 bg-slate-50 px-3 text-sm text-slate-500">
                                                                    {condition.thresholdUnit}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Hapus */}
                                                        <div className="flex items-end">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    removeConditionFromGroup(group.id, condition.id)
                                                                }
                                                                className="flex h-[46px] w-[40px] items-center justify-center rounded-xl text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                                            >
                                                                <Trash2 size={18} />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {condition.source === "DEVICE_METRIC" && (
                                                        <div className="mt-4">
                                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                                Perangkat Feeder
                                                            </label>
                                                            <select
                                                                value={condition.deviceId ?? ""}
                                                                onChange={(e) =>
                                                                    updateConditionGroup(group.id, (currentGroup) => ({
                                                                        ...currentGroup,
                                                                        conditions: currentGroup.conditions.map((item) =>
                                                                            item.id === condition.id
                                                                                ? {
                                                                                    ...item,
                                                                                    deviceId: e.target.value || null,
                                                                                }
                                                                                : item
                                                                        ),
                                                                    }))
                                                                }
                                                                className="h-[46px] w-full max-w-[420px] rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-blue-500"
                                                            >
                                                                <option value="">Pilih feeder</option>
                                                                {feederOptions.map((device) => (
                                                                    <option key={device.id} value={device.id}>
                                                                        {device.name}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    )}
                                                </div>

                                                {conditionIndex < group.conditions.length - 1 && (
                                                    <div className="my-3 flex justify-center">
                                                        <div className="inline-flex overflow-hidden rounded-full border border-slate-300 bg-white">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    updateConditionGroup(group.id, (currentGroup) => ({
                                                                        ...currentGroup,
                                                                        logicOperator: "AND",
                                                                    }))
                                                                }
                                                                className={`px-4 py-1.5 text-xs font-semibold ${group.logicOperator === "AND"
                                                                    ? "bg-blue-600 text-white"
                                                                    : "text-slate-600"
                                                                    }`}
                                                            >
                                                                DAN
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    updateConditionGroup(group.id, (currentGroup) => ({
                                                                        ...currentGroup,
                                                                        logicOperator: "OR",
                                                                    }))
                                                                }
                                                                className={`px-4 py-1.5 text-xs font-semibold ${group.logicOperator === "OR"
                                                                    ? "bg-blue-600 text-white"
                                                                    : "text-slate-600"
                                                                    }`}
                                                            >
                                                                ATAU
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}

                                    <div className="flex justify-start">
                                        <button
                                            type="button"
                                            onClick={() => addConditionToGroup(group.id)}
                                            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-600 transition hover:bg-blue-50"
                                        >
                                            <CirclePlus size={16} />
                                            Tambah Indikator
                                        </button>
                                    </div>

                                    {conditionGroups.length > 1 && (
                                        <div className="pt-1">
                                            <button
                                                type="button"
                                                onClick={() => removeGroup(group.id)}
                                                className="text-sm font-medium text-red-600 hover:underline"
                                            >
                                                Hapus {group.label}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}

                        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                            <div>
                                <div className="mb-2 text-sm font-medium text-slate-700">
                                    Logika Antar Grup:
                                </div>
                                <div className="inline-flex overflow-hidden rounded-full border border-slate-300 bg-white">
                                    <button
                                        type="button"
                                        onClick={() => setGroupLogicOperator("AND")}
                                        className={`px-4 py-1.5 text-xs font-semibold ${groupLogicOperator === "AND"
                                            ? "bg-blue-600 text-white"
                                            : "text-slate-600"
                                            }`}
                                    >
                                        DAN
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setGroupLogicOperator("OR")}
                                        className={`px-4 py-1.5 text-xs font-semibold ${groupLogicOperator === "OR"
                                            ? "bg-blue-600 text-white"
                                            : "text-slate-600"
                                            }`}
                                    >
                                        ATAU
                                    </button>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={addGroup}
                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-white px-4 py-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50"
                            >
                                <CirclePlus size={16} />
                                Tambah Grup Parameter
                            </button>
                        </div>
                    </div>
                </section>

                {/* Catatan */}
                <section>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Catatan / Instruksi Prosedur Standar{" "}
                        <span className="text-red-500">*</span>
                    </label>
                    <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={4}
                        className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-500"
                        placeholder="Masukkan instruksi prosedur standar"
                    />
                </section>

                {/* Pelaksana & Iterasi */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
                    <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-700">
                            Pelaksana Tugas / Dikerjakan Oleh{" "}
                            <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={assigneeRole}
                            onChange={(e) => setAssigneeRole(e.target.value as "PENGELOLA")}
                            className="h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-blue-500"
                        >
                            <option value="PENGELOLA">Pengelola Tambak</option>
                        </select>

                        <p className="mt-2 text-xs text-slate-500">
                            Pilihan petugas aktif: {pondUsers.length} pengguna lapangan.
                        </p>
                    </div>

                    {/* <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-700">
                            Jumlah Iterasi Pelaksanaan <span className="text-red-500">*</span>
                        </label>
                        <div className="flex h-[48px] rounded-xl border border-slate-300 focus-within:border-blue-500">
                            <input
                                value={iterationCount}
                                onChange={(e) => setIterationCount(e.target.value)}
                                className="w-full rounded-l-xl px-4 text-sm outline-none"
                                placeholder="1"
                            />
                            <div className="flex min-w-[90px] items-center justify-center rounded-r-xl border-l border-slate-300 bg-slate-50 px-3 text-sm text-slate-600">
                                Kali Siklus
                            </div>
                        </div>
                    </div> */}
                </section>

                {/* Step 3 */}
                <section>
                    <div className="mb-4 flex items-center gap-2">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                            3
                        </div>
                        <h2 className="text-[18px] font-bold text-slate-800">
                            Pengeluaran & Pemasukan Barang
                        </h2>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                        <div className="space-y-4">
                            {inventoryLines.map((line) => (
                                <div
                                    key={line.id}
                                    className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 p-4 xl:grid-cols-[1fr_1fr_110px_140px_40px]"
                                >
                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-slate-700">
                                            Jenis Alokasi
                                        </label>
                                        <select
                                            value={line.allocationType}
                                            onChange={(e) =>
                                                updateInventoryLine(
                                                    line.id,
                                                    "allocationType",
                                                    e.target.value
                                                )
                                            }
                                            className="h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-blue-500"
                                        >
                                            <option value="OUT">Pengeluaran (Pemakaian)</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-slate-700">
                                            Nama Barang
                                        </label>
                                        <select
                                            value={line.inventoryItemId}
                                            onChange={(e) =>
                                                updateInventoryLine(line.id, "inventoryItemId", e.target.value)
                                            }
                                            className="h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-blue-500"
                                        >
                                            <option value="">Pilih barang</option>
                                            {inventoryItems.map((item) => (
                                                <option key={item.id} value={item.id}>
                                                    {item.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-slate-700">
                                            Satuan
                                        </label>
                                        <input
                                            value={line.unit}
                                            readOnly
                                            className="h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-4 text-sm text-slate-600 outline-none"
                                        />
                                    </div>

                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-slate-700">
                                            Jumlah
                                        </label>
                                        <input
                                            value={line.quantity}
                                            onChange={(e) =>
                                                updateInventoryLine(line.id, "quantity", e.target.value)
                                            }
                                            className="h-[46px] w-full rounded-xl border border-slate-300 px-4 text-sm outline-none focus:border-blue-500"
                                            placeholder="0"
                                        />
                                    </div>

                                    <div className="flex items-end">
                                        <button
                                            type="button"
                                            onClick={() => removeInventoryLine(line.id)}
                                            className="flex h-[46px] w-[40px] items-center justify-center rounded-xl text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="mt-4">
                            <button
                                type="button"
                                onClick={addInventoryLine}
                                className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-600 transition hover:bg-blue-50"
                            >
                                <CirclePlus size={16} />
                                Tambah Barang
                            </button>
                        </div>
                    </div>
                </section>

                {/* Footer action */}
                <section className="sticky bottom-0 z-10 mt-8 border-t border-slate-200 bg-white/95 py-4 backdrop-blur">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <Link
                            href="/reminders"
                            className="inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-slate-500 transition hover:bg-slate-50"
                        >
                            <ArrowLeft size={16} />
                            Batal
                        </Link>

                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={submitting}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Check size={16} />
                            {submitting ? "Menyimpan..." : "Simpan Jadwal & Pengingat"}
                        </button>
                    </div>
                </section>
            </div>
        </div>
    );
}