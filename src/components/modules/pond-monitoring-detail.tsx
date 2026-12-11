"use client";

import Link from "next/link";

import {
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    ArrowLeft,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
} from "lucide-react";

// ======================================================
// TYPES
// ======================================================

type Parameter = "PH" | "TEMPERATURE" | "TDS";
type SelectedParameter = Parameter | "FEEDER";

type Status =
    | "NORMAL"
    | "NEEDS_ATTENTION"
    | "NOT_CONFIGURED";

type Reading = {
    id: string;
    deviceId: string;
    parameter: Parameter;
    value: number;
    unit: string;
    measuredAt: string;
    deviceName: string | null;
};

type LatestReading = {
    value: number;
    unit: string;
    measuredAt: string;
    deviceName: string | null;
} | null;

type FeederReading = {
    id: string;
    deviceId: string;
    value: number;
    unit: string;
    measuredAt: string;
    deviceName: string;
    deviceCode: string;
};
type FeederState = "EMPTY" | "FILLED" | "FULL" | "STALE" | "NO_DATA";

type Threshold = {
    minimum: number | null;
    maximum: number | null;
};

type PondDetailData = {
    pond: {
        id: string;
        name: string;
        description: string | null;
        isActive: boolean;
    };

    devices: {
        id: string;
        name: string;
        deviceCode: string;
        isActive: boolean;
        lastSeenAt: string | null;
    }[];

    selectedDate: string;

    latest: Record<Parameter, LatestReading>;

    readings: Reading[];
    feederReadings: FeederReading[];
    feeder: {
        deviceId: string | null;
        deviceCode: string | null;
        deviceName: string | null;
        value: number | null;
        unit: string;
        measuredAt: string | null;
        state: FeederState;
    };

    thresholds: Record<Parameter, Threshold>;
    thresholdConflicts: Record<Parameter, boolean>;
    status: Record<Parameter, Status>;
};

type ApiResponse = {
    success: boolean;
    message?: string;
    data: PondDetailData;
};

type TableRow = {
    key: string;
    measuredAt: string;
    values: Record<Parameter, number | null>;
};

// ======================================================
// CONSTANTS
// ======================================================

const PARAMETER_OPTIONS: {
    key: SelectedParameter;
    label: string;
    shortLabel: string;
    color: string;
}[] = [
        {
            key: "PH",
            label: "pH Air",
            shortLabel: "pH",
            color: "text-blue-600",
        },
        {
            key: "TEMPERATURE",
            label: "Suhu Air",
            shortLabel: "Suhu",
            color: "text-green-600",
        },
        {
            key: "TDS",
            label: "TDS Air",
            shortLabel: "TDS",
            color: "text-amber-500",
        },
        {
            key: "FEEDER",
            label: "Sisa Pakan Feeder",
            shortLabel: "AutoFeeder",
            color: "text-emerald-600",
        },
    ];

const PAGE_SIZE = 5;
// ======================================================
// FORMAT FUNCTIONS
// ======================================================
function getJakartaDateKey(value: string) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date(value));
}
function formatNumber(value: number) {
    return new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2,
    }).format(value);
}

function getTodayJakarta() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());
}

function getEarliestJakartaDate() {
    const [year, month, day] = getTodayJakarta().split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day) - 6 * 24 * 60 * 60 * 1000);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function formatDate(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
    })
        .format(date)
        .replace(/\./g, "");
}

function formatTime(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: "Asia/Jakarta",
    }).format(date);
}
function formatTimeWithSeconds(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
        timeZone: "Asia/Jakarta",
    }).format(date);
}

function formatDateTime(value: string) {
    return `${formatDate(value)}, ${formatTime(value)} WIB`;
}
function formatDateTimeWithSeconds(value: string) {
    return `${formatDate(value)}, ${formatTimeWithSeconds(value)} WIB`;
}
function getTimeKey(value: string) {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
    }).formatToParts(new Date(value));

    const get = (type: string) =>
        parts.find((part) => part.type === type)?.value ?? "";

    return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

function formatParameterValue(
    parameter: Parameter,
    value: number | null
) {
    if (value === null) return "—";

    const formatted = formatNumber(value);

    if (parameter === "TEMPERATURE") {
        return `${formatted}°C`;
    }

    if (parameter === "TDS") {
        return `${formatted} mg/L`;
    }

    return formatted;
}

// ======================================================
// STATUS FUNCTIONS
// ======================================================

function getStatusLabel(status: Status) {
    switch (status) {
        case "NORMAL":
            return "Normal";

        case "NEEDS_ATTENTION":
            return "Perlu Tindakan";

        default:
            return "Atur ambang batas";
    }
}

function getStatusClass(status: Status) {
    switch (status) {
        case "NORMAL":
            return "bg-green-50 text-green-700";

        case "NEEDS_ATTENTION":
            return "bg-red-50 text-red-600";

        default:
            return "bg-slate-100 text-slate-500";
    }
}

function getThresholdLabel(threshold: Threshold) {
    const { minimum, maximum } = threshold;

    if (minimum !== null && maximum !== null) {
        return `Rentang normal: ${formatNumber(minimum)}–${formatNumber(maximum)}`;
    }

    if (minimum !== null) {
        return `Batas minimum: ${formatNumber(minimum)}`;
    }

    if (maximum !== null) {
        return `Batas maksimum: ${formatNumber(maximum)}`;
    }

    return "Rentang normal belum diatur";
}

// ======================================================
// TREND CHART
// ======================================================

function TrendChart({
    readings,
    threshold,
    status,
    showSeconds,
}: {
    readings: Array<{ value: number; measuredAt: string }>;
    threshold: Threshold;
    status: Status;
    showSeconds: boolean;
}) {
    const WIDTH = 1000;
    const HEIGHT = 230;

    const LEFT = 58;
    const RIGHT = 985;
    const TOP = 18;
    const BOTTOM = 175;

    if (readings.length === 0) {
        return (
            <div className="
            flex h-[230px] flex-col
            items-center justify-center
            text-sm text-slate-400
        ">
                <p>Belum ada data pembacaan.</p>
                <p className="mt-1 text-xs">
                    Data sensor akan ditampilkan di sini.
                </p>
            </div>
        );
    }

    const values = readings.map(
        (reading) => reading.value
    );

    const dataMin = Math.min(...values);
    const dataMax = Math.max(...values);

    let minValue =
        threshold.minimum ?? dataMin;

    let maxValue =
        threshold.maximum ?? dataMax;

    minValue = Math.min(minValue, dataMin);
    maxValue = Math.max(maxValue, dataMax);

    if (minValue === maxValue) {
        minValue -= 1;
        maxValue += 1;
    } else {
        const padding =
            (maxValue - minValue) * 0.08;

        if (threshold.minimum === null) {
            minValue -= padding;
        }

        if (threshold.maximum === null) {
            maxValue += padding;
        }
    }

    const y = (value: number) => {
        return (
            BOTTOM -
            ((value - minValue) /
                (maxValue - minValue)) *
            (BOTTOM - TOP)
        );
    };

    const x = (index: number) => {
        if (readings.length === 1) {
            return (LEFT + RIGHT) / 2;
        }

        return (
            LEFT +
            (index / (readings.length - 1)) *
            (RIGHT - LEFT)
        );
    };

    const points = readings.map(
        (reading, index) => ({
            x: x(index),
            y: y(reading.value),
            value: reading.value,
            time: reading.measuredAt,
        })
    );

    const path = points
        .map(
            (point, index) =>
                `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`
        )
        .join(" ");

    const ticks = Array.from(
        { length: 5 },
        (_, index) =>
            maxValue -
            (index / 4) * (maxValue - minValue)
    );

    const labelIndexes = [
        ...new Set(
            Array.from(
                { length: Math.min(5, readings.length) },
                (_, index) =>
                    Math.round(
                        (index / Math.max(
                            1,
                            Math.min(5, readings.length) - 1
                        )) *
                        (readings.length - 1)
                    )
            )
        ),
    ];

    const lineColor =
        status === "NEEDS_ATTENTION"
            ? "#dc2626"
            : "#16a34a";

    const showNormalArea =
        threshold.minimum !== null ||
        threshold.maximum !== null;

    const areaTop = y(
        threshold.maximum ?? maxValue
    );

    const areaBottom = y(
        threshold.minimum ?? minValue
    );

    return (
        <div className="w-full">
            <svg
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                className="h-[230px] w-full overflow-visible"
                role="img"
                aria-label="Grafik tren kualitas air kolam"
            >
                {/* NORMAL AREA */}

                {showNormalArea && (
                    <rect
                        x={LEFT}
                        y={areaTop}
                        width={RIGHT - LEFT}
                        height={Math.max(
                            0,
                            areaBottom - areaTop
                        )}
                        fill="#16a34a"
                        opacity="0.06"
                    />
                )}

                {/* HORIZONTAL GRID */}

                {ticks.map((tick, index) => {
                    const position = y(tick);

                    return (
                        <g key={index}>
                            <line
                                x1={LEFT}
                                x2={RIGHT}
                                y1={position}
                                y2={position}
                                stroke="#e2e8f0"
                                strokeWidth="1"
                            />

                            <text
                                x={8}
                                y={position + 4}
                                fontSize="11"
                                fill="#64748b"
                            >
                                {formatNumber(tick)}
                            </text>
                        </g>
                    );
                })}

                {/* TREND LINE */}

                <path
                    d={path}
                    fill="none"
                    stroke={lineColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />

                {/* DATA POINTS */}

                {points.map((point, index) => (
                    <g key={index}>
                        <circle
                            cx={point.x}
                            cy={point.y}
                            r="4"
                            fill="white"
                            stroke={lineColor}
                            strokeWidth="2"
                        />

                        <title>
                            {(showSeconds
                                ? formatTimeWithSeconds(point.time)
                                : formatTime(point.time)
                            )}:{" "}
                            {formatNumber(point.value)}
                        </title>
                    </g>
                ))}

                {/* X AXIS LABELS */}

                {labelIndexes.map((index) => (
                    <text
                        key={index}
                        x={points[index].x}
                        y={207}
                        textAnchor="middle"
                        fontSize="11"
                        fill="#64748b"
                    >
                        {showSeconds
                            ? formatTimeWithSeconds(points[index].time)
                            : formatTime(points[index].time)}
                    </text>
                ))}
            </svg>
        </div>
    );
}

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function PondMonitoringDetail({
    pondId,
}: {
    pondId: string;
}) {
    const [selectedDate, setSelectedDate] =
        useState(getTodayJakarta);

    const [selectedParameter, setSelectedParameter] =
        useState<SelectedParameter>("PH");

    const [data, setData] =
        useState<PondDetailData | null>(null);

    const [loading, setLoading] =
        useState(true);
    const [refreshKey, setRefreshKey] = useState(0);

    const [error, setError] =
        useState("");

    const [offset, setOffset] =
        useState(0);

    const [currentPage, setCurrentPage] =
        useState(1);

    // ============================================
    // FETCH API
    // ============================================



    // ============================================
    // INITIAL FETCH - AMBIL DATA AWAL
    // ============================================

    useEffect(() => {
        const controller = new AbortController();

        async function fetchDetail() {
            setLoading(true);
            setError("");

            try {
                const response = await fetch(
                    `/api/monitoring/${encodeURIComponent(pondId)}?date=${selectedDate}`,
                    {
                        method: "GET",
                        cache: "no-store",
                        signal: controller.signal,
                    }
                );

                const json = await response.json() as ApiResponse;

                if (!response.ok || !json.success) {
                    throw new Error(
                        json.message ?? "Gagal mengambil data monitoring."
                    );
                }

                setData(json.data);
                setOffset(0);
                setCurrentPage(1);

            } catch (err) {
                if (controller.signal.aborted) return;

                setError(
                    err instanceof Error
                        ? err.message
                        : "Terjadi kesalahan."
                );

            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void fetchDetail();

        return () => {
            controller.abort();
        };

    }, [pondId, selectedDate, refreshKey]);


    // ============================================
    // FIREBASE REALTIME LISTENER - SSE
    // ============================================

    useEffect(() => {

        // Listener hanya aktif ketika melihat tanggal hari ini.
        // Histori tanggal sebelumnya tetap menggunakan API GET.
        if (
            !data ||
            data.selectedDate !== selectedDate ||
            selectedDate !== getTodayJakarta()
        ) {
            return;
        }

        const eventSource = new EventSource(
            `/api/monitoring/${encodeURIComponent(pondId)}/streams`
        );

        eventSource.addEventListener("telemetry", (event) => {

            try {
                const message = event as MessageEvent<string>;

                const payload = JSON.parse(message.data) as {
                    pondId: string;
                    deviceId: string;
                    readings: Reading[];
                };

                const incomingReadings = payload.readings.filter(
                    (reading) =>
                        getJakartaDateKey(reading.measuredAt) === selectedDate
                );

                if (incomingReadings.length === 0) return;

                setData((current) => {

                    if (
                        !current ||
                        current.selectedDate !== selectedDate
                    ) {
                        return current;
                    }

                    // Gabungkan data lama dan data terbaru.
                    // Gunakan device + parameter + timestamp
                    // sebagai identitas pembacaan.
                    const readingMap = new Map<string, Reading>();

                    const getReadingKey = (reading: Reading) =>
                        `${reading.deviceId}:${reading.parameter}:${new Date(reading.measuredAt).getTime()}`;

                    for (const reading of current.readings) {
                        readingMap.set(
                            getReadingKey(reading),
                            reading
                        );
                    }

                    for (const reading of incomingReadings) {
                        readingMap.set(
                            getReadingKey(reading),
                            reading
                        );
                    }

                    const updatedReadings = Array.from(
                        readingMap.values()
                    ).sort(
                        (a, b) =>
                            new Date(b.measuredAt).getTime() -
                            new Date(a.measuredAt).getTime()
                    );

                    // Hitung ulang nilai terbaru setiap parameter.
                    const updatedLatest: Record<Parameter, LatestReading> = {
                        PH: null,
                        TEMPERATURE: null,
                        TDS: null,
                    };

                    for (const reading of updatedReadings) {

                        if (updatedLatest[reading.parameter] === null) {
                            updatedLatest[reading.parameter] = {
                                value: reading.value,
                                unit: reading.unit,
                                measuredAt: reading.measuredAt,
                                deviceName: reading.deviceName,
                            };
                        }
                    }

                    // Hitung ulang status berdasarkan ambang batas.
                    const updatedStatus: Record<Parameter, Status> = {
                        PH: "NOT_CONFIGURED",
                        TEMPERATURE: "NOT_CONFIGURED",
                        TDS: "NOT_CONFIGURED",
                    };

                    const parameters: Parameter[] = [
                        "PH",
                        "TEMPERATURE",
                        "TDS",
                    ];

                    for (const parameter of parameters) {

                        const reading = updatedLatest[parameter];
                        const threshold = current.thresholds[parameter];

                        if (
                            !reading ||
                            current.thresholdConflicts[parameter] ||
                            (
                                threshold.minimum === null &&
                                threshold.maximum === null
                            )
                        ) {
                            updatedStatus[parameter] = "NOT_CONFIGURED";
                            continue;
                        }

                        const belowMinimum =
                            threshold.minimum !== null &&
                            reading.value < threshold.minimum;

                        const aboveMaximum =
                            threshold.maximum !== null &&
                            reading.value > threshold.maximum;

                        updatedStatus[parameter] =
                            belowMinimum || aboveMaximum
                                ? "NEEDS_ATTENTION"
                                : "NORMAL";
                    }

                    return {
                        ...current,
                        readings: updatedReadings,
                        latest: updatedLatest,
                        status: updatedStatus,
                    };
                });

            } catch (error) {
                console.error(
                    "Gagal memproses telemetry SSE:",
                    error
                );
            }
        });

        eventSource.addEventListener("feeder", (event) => {
            try {
                const message = event as MessageEvent<string>;
                const payload = JSON.parse(message.data) as {
                    pondId: string;
                    reading: FeederReading;
                };

                if (payload.pondId !== pondId) return;

                const incoming = payload.reading;
                if (
                    getJakartaDateKey(incoming.measuredAt) !== selectedDate
                ) {
                    return;
                }

                setData((current) => {
                    if (
                        !current ||
                        current.selectedDate !== selectedDate
                    ) {
                        return current;
                    }

                    const getFeederReadingKey = (reading: FeederReading) =>
                        `${reading.deviceId}:${new Date(reading.measuredAt).getTime()}`;

                    const readingMap = new Map<string, FeederReading>(
                        current.feederReadings.map((reading) => [
                            getFeederReadingKey(reading),
                            reading,
                        ] as const)
                    );
                    readingMap.set(getFeederReadingKey(incoming), incoming);

                    const updatedFeederReadings = Array.from(
                        readingMap.values()
                    )
                        .sort(
                            (a, b) =>
                                new Date(a.measuredAt).getTime() -
                                new Date(b.measuredAt).getTime()
                        )
                        .slice(-20_000);

                    const incomingAt = new Date(incoming.measuredAt).getTime();
                    const currentLatestAt = current.feeder.measuredAt
                        ? new Date(current.feeder.measuredAt).getTime()
                        : 0;
                    const shouldUpdateLatest = incomingAt >= currentLatestAt;

                    const nextFeeder = shouldUpdateLatest
                        ? {
                            deviceId: incoming.deviceId,
                            deviceCode: incoming.deviceCode,
                            deviceName: incoming.deviceName,
                            value: incoming.value,
                            unit: incoming.unit,
                            measuredAt: incoming.measuredAt,
                            state: incoming.value <= 0
                                ? "EMPTY" as const
                                : incoming.value >= 100
                                    ? "FULL" as const
                                    : "FILLED" as const,
                        }
                        : current.feeder;

                    return {
                        ...current,
                        feederReadings: updatedFeederReadings,
                        feeder: nextFeeder,
                    };
                });
            } catch (error) {
                console.error(
                    "Gagal memproses telemetry Auto-Feeder SSE:",
                    error
                );
            }
        });

        // EventSource otomatis mencoba menyambungkan ulang
        // jika koneksi terputus.
        eventSource.onerror = () => {
            console.warn(
                "Koneksi monitoring terputus. Mencoba menyambungkan kembali..."
            );
        };

        return () => {
            eventSource.close();
        };

    }, [pondId, selectedDate, data?.selectedDate]);


    // ============================================
    // SELECTED PARAMETER READINGS
    // ============================================

    const parameterReadings = useMemo(() => {
        const rows = selectedParameter === "FEEDER"
            ? (data?.feederReadings ?? [])
            : (data?.readings ?? []).filter((reading) => reading.parameter === selectedParameter);
        return [...rows].sort((a, b) => new Date(a.measuredAt).getTime() - new Date(b.measuredAt).getTime());
    }, [data, selectedParameter]);

    // ============================================
    // TIMELINE
    // ============================================

    const maxOffset = Math.max(
        0,
        parameterReadings.length - 5
    );

    const visibleReadings =
        parameterReadings.slice(
            offset,
            offset + 5
        );

    // ============================================
    // TABLE DATA
    // ============================================

    const tableRows = useMemo(() => {
        const grouped = new Map<string, TableRow>();

        for (const reading of data?.readings ?? []) {
            const key = getTimeKey(reading.measuredAt);

            let row = grouped.get(key);

            if (!row) {
                row = {
                    key,
                    measuredAt: reading.measuredAt,

                    values: {
                        PH: null,
                        TEMPERATURE: null,
                        TDS: null,
                    },
                };

                grouped.set(key, row);
            }

            row.values[reading.parameter] =
                reading.value;

            if (
                new Date(reading.measuredAt).getTime() >
                new Date(row.measuredAt).getTime()
            ) {
                row.measuredAt = reading.measuredAt;
            }
        }

        return Array.from(grouped.values()).sort(
            (a, b) =>
                new Date(b.measuredAt).getTime() -
                new Date(a.measuredAt).getTime()
        );
    }, [data]);

    // ============================================
    // PAGINATION
    // ============================================

    const totalPages = Math.max(
        1,
        Math.ceil(tableRows.length / PAGE_SIZE)
    );

    const paginatedRows = tableRows.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE
    );

    const startItem =
        tableRows.length === 0
            ? 0
            : (currentPage - 1) * PAGE_SIZE + 1;

    const endItem = Math.min(
        currentPage * PAGE_SIZE,
        tableRows.length
    );

    // ============================================
    // SELECTED DATA
    // ============================================

    const latest = selectedParameter === "FEEDER"
        ? (data?.feeder?.value !== null && data?.feeder?.value !== undefined && data.feeder.measuredAt
            ? { value: data.feeder.value, unit: data.feeder.unit, measuredAt: data.feeder.measuredAt, deviceName: data.feeder.deviceName }
            : null)
        : data?.latest[selectedParameter] ?? null;

    const threshold = selectedParameter === "FEEDER"
        ? { minimum: 0, maximum: 100 }
        : data?.thresholds[selectedParameter] ?? { minimum: null, maximum: null };

    const status: Status = selectedParameter === "FEEDER"
        ? data?.feeder?.state === "EMPTY" ? "NEEDS_ATTENTION"
            : data?.feeder?.state === "FILLED" || data?.feeder?.state === "FULL" ? "NORMAL"
                : "NOT_CONFIGURED"
        : data?.status[selectedParameter] ?? "NOT_CONFIGURED";

    const sensorName = selectedParameter === "FEEDER"
        ? data?.feeder?.deviceName ?? "Auto-Feeder belum teridentifikasi"
        : latest?.deviceName ?? data?.devices.find((device) => device.isActive)?.name ?? "Sensor belum teridentifikasi";

    const feederStateLabel = data?.feeder?.state === "EMPTY" ? "Kosong"
        : data?.feeder?.state === "FULL" ? "Penuh"
            : data?.feeder?.state === "FILLED" ? "Terisi"
                : data?.feeder?.state === "STALE" ? "Data tidak diperbarui"
                    : "Belum ada data";

    // ============================================
    // RENDER
    // ============================================

    return (
        <div className="space-y-5">

            {/* ====================================== */}
            {/* PAGE TITLE */}
            {/* ====================================== */}

            <div className="
            flex flex-wrap items-center
            justify-between gap-3
        ">

                <div className="flex items-center gap-3">

                    <Link
                        href="/monitoring"
                        aria-label="Kembali ke monitoring"
                        className="
                flex h-9 w-9 shrink-0
                items-center justify-center
                rounded-lg border border-slate-200
                text-slate-600 transition
                hover:bg-slate-50
                "
                    >
                        <ArrowLeft size={18} />
                    </Link>

                    <div>
                        <h1 className="
                text-2xl font-bold
                tracking-tight text-[#252525]
                sm:text-[30px]
                ">
                            {data?.pond.name ?? "Detail Kolam"}

                            {data?.pond.description && (
                                <span className="ml-2">
                                    "{data.pond.description}"
                                </span>
                            )}
                        </h1>

                        <p className="
                mt-1 text-xs text-slate-500
                ">
                            Monitoring kualitas air dan sisa pakan feeder · pembaruan otomatis setiap 15 detik
                        </p>
                    </div>

                </div>

                <button
                    type="button"
                    onClick={() => {
                        setSelectedDate((value) => value);
                        // Memuat ulang data melalui state tanggal
                        // dapat dilakukan menggunakan tombol browser
                        // atau perubahan tanggal.
                    }}
                    className="
                hidden items-center gap-2
                rounded-lg border border-slate-200
                px-3 py-2 text-xs text-slate-500
                sm:inline-flex
            "
                    disabled
                >
                    <RefreshCw size={14} />
                    Monitoring
                </button>

            </div>

            {/* ====================================== */}
            {/* MAIN CONTAINER */}
            {/* ====================================== */}

            <div className="
            rounded-2xl border
            border-[#cbd5e1] bg-white
            p-3 sm:p-4
        ">

                {/* ==================================== */}
                {/* DATE PICKER */}
                {/* ==================================== */}

                <div className="mb-4">

                    <label className="
                inline-flex h-[48px]
                cursor-pointer items-center
                gap-3 rounded-lg
                border border-blue-500
                px-3 text-sm font-medium
                text-slate-700
                hover:bg-blue-50/30
            ">

                        <CalendarDays
                            size={27}
                            strokeWidth={1.5}
                            className="text-blue-600"
                        />

                        <input
                            type="date"
                            min={getEarliestJakartaDate()}
                            max={getTodayJakarta()}
                            value={selectedDate}
                            onChange={(event) => {
                                setSelectedDate(event.target.value);
                                setCurrentPage(1);
                                setOffset(0);
                            }}
                            className="
                    w-[135px] cursor-pointer
                    border-0 bg-transparent
                    text-sm outline-none
                "
                        />

                    </label>

                </div>

                {/* ==================================== */}
                {/* GRAPH TITLE */}
                {/* ==================================== */}

                <h2 className="
            mb-3 text-[21px]
            font-semibold text-[#252525]
            ">
                    {selectedParameter === "FEEDER" ? "Grafik Tren · Parameter AutoFeeder" : "Grafik Tren"}
                </h2>

                {/* ==================================== */}
                {/* GRAPH CONTAINER */}
                {/* ==================================== */}

                <section className="
            rounded-xl border
            border-slate-200 bg-white
            p-3 sm:p-4
            ">

                    {/* GRAPH HEADER */}

                    <div className="
                flex flex-wrap items-center
                justify-between gap-3
            ">

                        {/* PARAMETER TABS */}

                        <div className="
                flex rounded-lg
                bg-slate-100 p-1
                " role="tablist">

                            {PARAMETER_OPTIONS.map((parameter) => (
                                <button
                                    key={parameter.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={
                                        selectedParameter === parameter.key
                                    }
                                    onClick={() => {
                                        setSelectedParameter(parameter.key);
                                        setOffset(0);
                                    }}
                                    className={`
                        min-w-[76px]
                        rounded-md px-4 py-1.5
                        text-xs font-medium
                        transition-all
                        ${selectedParameter === parameter.key
                                            ? "bg-white text-blue-600 shadow-sm"
                                            : "text-slate-500 hover:text-slate-800"
                                        }
                    `}
                                >
                                    {parameter.shortLabel}
                                </button>
                            ))}

                        </div>

                        {/* CURRENT VALUE */}

                        <div className="
                flex flex-wrap items-center gap-3
                ">

                            <span className="
                    text-[26px] font-bold
                    tabular-nums text-[#111827]
                ">
                                {latest
                                    ? `${formatNumber(latest.value)}${selectedParameter === "FEEDER" ? "%" : ""}`
                                    : "—"}
                            </span>

                            <span className={`
                    inline-flex items-center
                    gap-2 rounded-full
                    px-3 py-1 text-xs
                    font-medium
                    ${getStatusClass(status)}
                `}>
                                <span className="
                    h-1.5 w-1.5
                    rounded-full bg-current
                    " />

                                {selectedParameter === "FEEDER" ? feederStateLabel : getStatusLabel(status)}
                            </span>

                        </div>

                        {/* NORMAL RANGE */}

                        <div className="
                w-full text-right
                text-[11px] text-slate-500
                sm:w-auto
                ">
                            {selectedParameter === "FEEDER" ? "Kapasitas hopper: 0–100%" : getThresholdLabel(threshold)}
                        </div>

                    </div>

                    {selectedParameter === "FEEDER" && (
                        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-200" aria-label={`Sisa pakan ${latest ? formatNumber(latest.value) : 0} persen`}>
                            <div className={`h-full rounded-full ${data?.feeder?.state === "EMPTY" ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${Math.max(0, Math.min(100, latest?.value ?? 0))}%` }} />
                        </div>
                    )}

                    {/* CHART */}

                    <div className="
                mt-3 border-t
                border-slate-100 pt-2
            ">

                        {loading ? (
                            <div className="
                    h-[230px] animate-pulse
                    rounded-lg bg-slate-50
                " />
                        ) : (
                            <TrendChart
                                readings={visibleReadings}
                                threshold={threshold}
                                status={status}
                                showSeconds={selectedParameter === "FEEDER"}
                            />
                        )}

                    </div>

                    {/* TIMELINE */}

                    <div className="
                mt-2 border-t
                border-slate-100 pt-3
            ">

                        <input
                            type="range"
                            min={0}
                            max={maxOffset}
                            step={1}
                            value={Math.min(offset, maxOffset)}
                            disabled={maxOffset === 0}
                            onChange={(event) =>
                                setOffset(Number(event.target.value))
                            }
                            aria-label="Geser timeline pembacaan sensor"
                            className="
                    h-1.5 w-full
                    cursor-pointer accent-blue-600
                    disabled:cursor-default
                "
                        />

                        <div className="
                mt-3 flex flex-wrap
                items-center justify-between
                gap-2 text-[10px]
                text-slate-500 sm:text-[11px]
                ">

                            <span>
                                Terakhir:{" "}
                                {latest
                                    ? selectedParameter === "FEEDER"
                                        ? formatDateTimeWithSeconds(latest.measuredAt)
                                        : formatDateTime(latest.measuredAt)
                                    : "Belum ada pembacaan"}
                            </span>

                            <span>
                                {sensorName}
                            </span>

                            <span className="
                    inline-flex items-center gap-2
                ">
                                {parameterReadings.length} pembacaan
                                <span>
                                    · Geser timeline ↔
                                </span>
                            </span>

                        </div>

                    </div>

                </section>

                {/* ==================================== */}
                {/* TABLE TITLE */}
                {/* ==================================== */}

                <h2 className="
            mb-2 mt-5 text-[21px]
            font-semibold text-[#252525]
            ">
                    Tabel Periode
                </h2>

                {/* ==================================== */}
                {/* TABLE */}
                {/* ==================================== */}

                {selectedParameter === "FEEDER" ? (
                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[480px] border-collapse text-center">
                                <thead><tr className="border-b border-slate-200 bg-white">
                                    <th className="px-4 py-3 text-sm font-medium text-slate-500">Waktu</th>
                                    <th className="px-4 py-3 text-sm font-medium text-emerald-600">Sisa Pakan</th>
                                    <th className="px-4 py-3 text-sm font-medium text-slate-500">Status</th>
                                    <th className="px-4 py-3 text-sm font-medium text-slate-500">Perangkat</th>
                                </tr></thead>
                                <tbody>
                                    {[...(data?.feederReadings ?? [])].slice(-200).reverse().map((reading, index) => (
                                        <tr key={reading.id} className={`border-b border-slate-100 ${index === 0 ? "bg-[#edf4ff] font-semibold" : "bg-white"}`}>
                                            <td className="px-4 py-3 text-sm text-slate-700">
                                                {formatDateTimeWithSeconds(reading.measuredAt)}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-slate-800">{formatNumber(reading.value)}%</td>
                                            <td className="px-4 py-3 text-sm text-slate-700">{reading.value <= 0 ? "Kosong" : reading.value >= 100 ? "Penuh" : "Terisi"}</td>
                                            <td className="px-4 py-3 text-sm text-slate-700">{reading.deviceName}</td>
                                        </tr>
                                    ))}
                                    {(data?.feederReadings ?? []).length === 0 && <tr><td colSpan={4} className="px-4 py-12 text-center text-sm text-slate-400">Belum ada data ultrasonik pada tanggal ini.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </section>
                ) : (
                    <section className="
            overflow-hidden rounded-xl
            border border-slate-200
            bg-white
            ">

                        <div className="overflow-x-auto">

                            <table className="
                w-full min-w-[650px]
                border-collapse text-center
                ">

                                <thead>

                                    <tr className="
                    border-b border-slate-200
                    bg-white
                    ">

                                        <th className="
                        w-[18%] px-4 py-3
                        text-sm font-medium
                        text-slate-500
                    ">
                                            Jam
                                        </th>

                                        <th className="
                        px-4 py-3 text-sm
                        font-medium text-blue-600
                    ">
                                            pH Air
                                        </th>

                                        <th className="
                        px-4 py-3 text-sm
                        font-medium text-green-600
                    ">
                                            Suhu Air
                                        </th>

                                        <th className="
                        px-4 py-3 text-sm
                        font-medium text-amber-500
                    ">
                                            TDS Air
                                        </th>

                                    </tr>

                                </thead>

                                <tbody>

                                    {loading ? (
                                        Array.from({ length: 5 }).map(
                                            (_, index) => (
                                                <tr key={index}>
                                                    {Array.from({ length: 4 }).map(
                                                        (_, cell) => (
                                                            <td
                                                                key={cell}
                                                                className="p-4"
                                                            >
                                                                <div className="
                                    mx-auto h-4
                                    w-16 animate-pulse
                                    rounded bg-slate-100
                                " />
                                                            </td>
                                                        )
                                                    )}
                                                </tr>
                                            )
                                        )
                                    ) : paginatedRows.length > 0 ? (
                                        paginatedRows.map((row, index) => (
                                            <tr
                                                key={row.key}
                                                className={`
                            border-b border-slate-100
                            transition hover:bg-slate-50
                            ${index === 0
                                                        ? "bg-[#edf4ff] font-semibold"
                                                        : "bg-white"
                                                    }
                        `}
                                            >

                                                <td className="
    border-r border-slate-200
    px-4 py-3 text-sm
    text-slate-700
">
                                                    {formatTimeWithSeconds(row.measuredAt)}
                                                </td>

                                                <td className="
                            border-r border-slate-200
                            px-4 py-3 text-sm
                            text-slate-800
                        ">
                                                    {formatParameterValue(
                                                        "PH",
                                                        row.values.PH
                                                    )}
                                                </td>

                                                <td className="
                            border-r border-slate-200
                            px-4 py-3 text-sm
                            text-slate-800
                        ">
                                                    {formatParameterValue(
                                                        "TEMPERATURE",
                                                        row.values.TEMPERATURE
                                                    )}
                                                </td>

                                                <td className="
                            px-4 py-3 text-sm
                            text-slate-800
                        ">
                                                    {formatParameterValue(
                                                        "TDS",
                                                        row.values.TDS
                                                    )}
                                                </td>

                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={4}
                                                className="
                            px-4 py-12
                            text-center text-sm
                            text-slate-400
                        "
                                            >
                                                Belum ada data pembacaan
                                                pada tanggal ini.
                                            </td>
                                        </tr>
                                    )}

                                </tbody>

                            </table>

                        </div>

                        {/* ================================== */}
                        {/* PAGINATION */}
                        {/* ================================== */}

                        <div className="
                flex flex-wrap
                items-center justify-between
                gap-3 border-t border-slate-100
                px-4 py-3
            ">

                            <p className="
                text-[11px] text-slate-500
                ">
                                Menampilkan{" "}
                                <strong>{startItem}</strong>
                                {" "}sampai{" "}
                                <strong>{endItem}</strong>
                                {" "}dari{" "}
                                <strong>{tableRows.length}</strong>
                                {" "}data pembacaan
                            </p>

                            <div className="
                flex items-center gap-1.5
                ">

                                <button
                                    type="button"
                                    disabled={currentPage === 1}
                                    onClick={() =>
                                        setCurrentPage((page) =>
                                            Math.max(1, page - 1)
                                        )
                                    }
                                    className="
                    inline-flex h-8
                    items-center gap-1
                    rounded-lg border
                    border-slate-200
                    px-2 text-[11px]
                    text-slate-600
                    hover:bg-slate-50
                    disabled:cursor-not-allowed
                    disabled:opacity-40
                    "
                                >
                                    <ChevronLeft size={14} />
                                    Sebelumnya
                                </button>

                                <span className="
                    inline-flex h-8 min-w-8
                    items-center justify-center
                    rounded-lg bg-blue-600
                    px-2 text-xs font-semibold
                    text-white
                ">
                                    {currentPage}
                                </span>

                                <span className="
                    px-1 text-xs text-slate-500
                ">
                                    / {totalPages}
                                </span>

                                <button
                                    type="button"
                                    disabled={
                                        currentPage >= totalPages
                                    }
                                    onClick={() =>
                                        setCurrentPage((page) =>
                                            Math.min(totalPages, page + 1)
                                        )
                                    }
                                    className="
                    inline-flex h-8
                    items-center gap-1
                    rounded-lg border
                    border-slate-200
                    px-2 text-[11px]
                    text-slate-600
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
                )}

            </div>

            {/* ====================================== */}
            {/* ERROR MESSAGE */}
            {/* ====================================== */}

            {error && (
                <div className="
        flex flex-wrap
        items-center justify-between
        gap-3 rounded-lg
        border border-red-200
        bg-red-50 p-4
    ">
                    <p className="text-sm text-red-700">
                        {error}
                    </p>

                    <button
                        type="button"
                        onClick={() => setRefreshKey((prev) => prev + 1)}
                        disabled={loading}
                        className="
            text-xs font-semibold
            text-red-700 hover:underline
            disabled:cursor-not-allowed
            disabled:opacity-50
        "
                    >
                        Coba lagi
                    </button>
                </div>
            )}

        </div>
    );
}