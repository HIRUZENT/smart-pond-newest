
"use client";

import Link from "next/link";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  Plus,
  Search,
  Droplets,
  RefreshCw,
  Gauge,
} from "lucide-react";

// ======================================================
// TYPES
// ======================================================

type Parameter =
  | "PH"
  | "TEMPERATURE"
  | "TDS";

type ParameterStatus =
  | "NORMAL"
  | "NEEDS_ATTENTION"
  | "NOT_CONFIGURED";

type PondHealth = ParameterStatus;

type FilterType =
  | "ALL"
  | "NORMAL"
  | "ATTENTION";

type Reading = {
  value: string | number;
  unit: string;
  measuredAt: string;
} | null;

type Threshold = {
  minimumValue: number | null;
  maximumValue: number | null;
  isConfigured: boolean;
  ruleCount: number;
  isConflict: boolean;
};

type PondSummary = {
  pond: {
    id: string;
    name: string;
    description: string | null;
  };

  latest: Record<Parameter, Reading>;

  status: Record<Parameter, ParameterStatus>;

  thresholds: Record<Parameter, Threshold>;

  overallStatus: PondHealth;

  devices: {
    id: string;
    name: string;
    deviceCode: string;
    lastSeenAt: string | null;
  }[];

  feeder: {
    deviceId: string | null;
    deviceCode: string | null;
    deviceName: string | null;
    value: number | null;
    unit: string;
    measuredAt: string | null;
    state: "EMPTY" | "FILLED" | "FULL" | "STALE" | "NO_DATA";
  };

  history: {
    id: string;
    parameter: string;
    value: string | number;
    unit: string;
    measuredAt: string;
  }[];
};

type MonitoringResponse = {
  success: boolean;
  message?: string;
  data: PondSummary[];
  updatedAt?: string;
};

// ======================================================
// PARAMETER CONFIGURATION
// ======================================================

const parameters: {
  key: Parameter;
  label: string;
}[] = [
    {
      key: "PH",
      label: "pH Air",
    },
    {
      key: "TEMPERATURE",
      label: "Suhu",
    },
    {
      key: "TDS",
      label: "TDS Air",
    },
  ];

// ======================================================
// FORMAT FUNCTIONS
// ======================================================

function formatNumber(value: string | number) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "—";
  }

  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(number);
}

function formatMeasurement(
  parameter: Parameter,
  reading: Reading
) {
  if (!reading) {
    return "—";
  }

  const value = formatNumber(reading.value);

  if (parameter === "PH") {
    return value;
  }

  if (parameter === "TEMPERATURE") {
    return `${value}${reading.unit || "°C"}`;
  }

  return `${value} ${reading.unit || "mg/L"}`;
}

function formatMeasuredAt(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  const dateLabel = new Intl.DateTimeFormat(
    "id-ID",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  )
    .format(date)
    .replace(/\./g, "");

  const timeLabel = new Intl.DateTimeFormat(
    "en-GB",
    {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }
  ).format(date);

  return `${dateLabel}, ${timeLabel}`;
}

// ======================================================
// STATUS FUNCTIONS
// ======================================================

function getParameterStatus(
  pond: PondSummary,
  parameter: Parameter
): ParameterStatus {
  const reading = pond.latest[parameter];

  if (!reading) {
    return "NOT_CONFIGURED";
  }

  return (
    pond.status?.[parameter] ??
    "NOT_CONFIGURED"
  );
}

function getPondHealth(
  pond: PondSummary
): PondHealth {
  if (pond.overallStatus) {
    return pond.overallStatus;
  }

  const statuses = parameters.map(
    (parameter) =>
      getParameterStatus(
        pond,
        parameter.key
      )
  );

  if (statuses.includes("NEEDS_ATTENTION")) {
    return "NEEDS_ATTENTION";
  }

  if (
    statuses.every(
      (status) => status === "NORMAL"
    )
  ) {
    return "NORMAL";
  }

  return "NOT_CONFIGURED";
}

function getStatusLabel(
  status: ParameterStatus,
  hasReading: boolean
) {
  if (!hasReading) {
    return "Belum ada data";
  }

  switch (status) {
    case "NORMAL":
      return "Normal";

    case "NEEDS_ATTENTION":
      return "Perlu Tindakan";

    default:
      return "Atur ambang batas";
  }
}

function getStatusColor(
  status: ParameterStatus
) {
  switch (status) {
    case "NORMAL":
      return "text-green-600";

    case "NEEDS_ATTENTION":
      return "text-red-600";

    default:
      return "text-slate-400";
  }
}

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function MonitoringDashboard() {
  const [ponds, setPonds] = useState<
    PondSummary[]
  >([]);

  const [filter, setFilter] =
    useState<FilterType>("ALL");

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);

  const [hasLoaded, setHasLoaded] = useState(false);

  const [error, setError] = useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  // ====================================================
  // FETCH MONITORING DATA
  // ====================================================

  const fetchMonitoring = useCallback(
    async (
      signal: AbortSignal
    ): Promise<PondSummary[]> => {
      const response = await fetch(
        "/api/monitoring",
        {
          method: "GET",
          cache: "no-store",
          signal,
        }
      );

      const json =
        (await response.json()) as MonitoringResponse;

      if (!response.ok || !json.success) {
        throw new Error(
          json.message ||
          "Gagal mengambil data monitoring."
        );
      }

      return Array.isArray(json.data)
        ? json.data
        : [];
    },
    []
  );

  // ====================================================
  // AUTOMATIC REFRESH EVERY 15 SECONDS
  // ====================================================

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let activeController: AbortController | null = null;
    let inFlight = false;
    let disposed = false;
    let firstRequest = true;

    const scheduleNext = () => {
      if (disposed) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void refreshMonitoring();
      }, 15_000);
    };

    async function refreshMonitoring() {
      if (disposed || inFlight) return;

      if (document.visibilityState !== "visible") {
        scheduleNext();
        return;
      }

      inFlight = true;
      const controller = new AbortController();
      activeController = controller;

      if (firstRequest) setLoading(true);

      try {
        const result = await fetchMonitoring(controller.signal);
        if (controller.signal.aborted || disposed) return;

        setPonds(result);
        setError("");
        setHasLoaded(true);
      } catch (err: unknown) {
        if (controller.signal.aborted || disposed) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat data kualitas air."
        );
      } finally {
        if (activeController === controller) activeController = null;
        inFlight = false;

        if (!controller.signal.aborted && !disposed) {
          setLoading(false);
          firstRequest = false;
          scheduleNext();
        }
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
      void refreshMonitoring();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    void refreshMonitoring();

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      activeController?.abort();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchMonitoring, refreshKey]);

  // ====================================================
  // SEARCH AND FILTER
  // ====================================================

  const filteredPonds = ponds.filter(
    (pond) => {
      const keyword = search
        .trim()
        .toLowerCase();

      const matchesSearch =
        !keyword ||
        pond.pond.name
          .toLowerCase()
          .includes(keyword) ||
        (pond.pond.description ?? "")
          .toLowerCase()
          .includes(keyword);

      const health = getPondHealth(pond);

      const matchesFilter =
        filter === "ALL" ||
        (
          filter === "NORMAL" &&
          health === "NORMAL"
        ) ||
        (
          filter === "ATTENTION" &&
          health === "NEEDS_ATTENTION"
        );

      return (
        matchesSearch &&
        matchesFilter
      );
    }
  );

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="space-y-6">

      {/* ============================================== */}
      {/* PAGE TITLE */}
      {/* ============================================== */}

      <div className="
        flex flex-wrap items-center
        justify-between gap-4
      ">
        <h2 className="
          text-[20px] font-semibold
          tracking-tight text-[#252525]
        ">
          Ringkasan Kualitas Kolam
        </h2>

        <Link
          href="/ponds"
          className="
            inline-flex h-[38px] items-center
            gap-2 rounded-lg bg-[#0866f5]
            px-4 text-[13px] font-medium
            text-white transition
            hover:bg-blue-700
          "
        >
          <Plus size={17} />
          Tambah Kolam
        </Link>
      </div>

      {/* ============================================== */}
      {/* FILTER TOOLBAR */}
      {/* ============================================== */}

      <section className="
        flex flex-wrap items-center
        gap-2 rounded-xl border
        border-slate-200 bg-white p-3
      ">

        {/* FILTER SEMUA */}

        <button
          type="button"
          onClick={() => setFilter("ALL")}
          aria-pressed={filter === "ALL"}
          className={`
            h-[29px] rounded-lg px-3
            text-[11px] font-semibold
            transition
            ${filter === "ALL"
              ? "bg-[#0866f5] text-white"
              : "border border-slate-200 text-slate-600 hover:bg-slate-50"
            }
          `}
        >
          Semua ({ponds.length})
        </button>

        {/* FILTER NORMAL */}

        <button
          type="button"
          onClick={() => setFilter("NORMAL")}
          aria-pressed={filter === "NORMAL"}
          className={`
            inline-flex h-[29px]
            items-center gap-2 rounded-lg
            border px-3 text-[11px]
            font-medium transition
            ${filter === "NORMAL"
              ? "border-green-600 bg-green-600 text-white"
              : "border-green-100 bg-green-50/30 text-green-700 hover:bg-green-50"
            }
          `}
        >
          <span className="
            h-[6px] w-[6px] rounded-full
            bg-current
          " />

          Normal
        </button>

        {/* FILTER PERLU TINDAKAN */}

        <button
          type="button"
          onClick={() =>
            setFilter("ATTENTION")
          }
          aria-pressed={
            filter === "ATTENTION"
          }
          className={`
            inline-flex h-[29px]
            items-center gap-2 rounded-lg
            border px-3 text-[11px]
            font-medium transition
            ${filter === "ATTENTION"
              ? "border-red-600 bg-red-600 text-white"
              : "border-red-100 bg-red-50/30 text-red-600 hover:bg-red-50"
            }
          `}
        >
          <span className="
            h-[6px] w-[6px] rounded-full
            bg-current
          " />

          Perlu Tindakan
        </button>

        {/* SEARCH */}

        <div className="
          relative ml-auto w-full
          sm:w-[318px]
        ">
          <Search
            size={15}
            className="
              absolute left-3 top-1/2
              -translate-y-1/2
              text-slate-500
            "
          />

          <input
            type="search"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            placeholder="Cari nama kolam atau komoditas..."
            className="
              h-[34px] w-full rounded-lg
              border border-slate-300
              bg-[#fffdfd] pl-9 pr-3
              text-[11px] text-slate-700
              outline-none transition
              placeholder:text-slate-400
              focus:border-blue-400
              focus:ring-2 focus:ring-blue-50
            "
          />
        </div>
      </section>

      {/* ============================================== */}
      {/* ERROR MESSAGE */}
      {/* ============================================== */}

      {error && (
        <div className="
          flex flex-wrap items-center
          justify-between gap-3
          rounded-lg border border-red-200
          bg-red-50 p-3
        ">
          <p className="text-sm text-red-700">
            {error}
          </p>

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              setError("");

              setRefreshKey(
                (previous) => previous + 1
              );
            }}
            className="
              inline-flex items-center gap-2
              text-xs font-semibold text-red-700
              transition hover:underline
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
          >
            <RefreshCw
              size={14}
              className={
                loading ? "animate-spin" : ""
              }
            />

            Coba Lagi
          </button>
        </div>
      )}

      {/* ============================================== */}
      {/* LOADING STATE */}
      {/* ============================================== */}

      {loading && (
        <div className="
          grid grid-cols-1 gap-4
          md:grid-cols-2 xl:grid-cols-3
        ">
          {Array.from({
            length: 5,
          }).map((_, index) => (
            <div
              key={index}
              className="
                h-[204px] animate-pulse
                rounded-xl border border-slate-200
                bg-slate-50 p-4
              "
            >
              <div className="
                h-4 w-32 rounded bg-slate-200
              " />

              <div className="
                mt-5 h-[88px] rounded-lg
                bg-slate-200
              " />
            </div>
          ))}
        </div>
      )}

      {/* ============================================== */}
      {/* POND CARDS */}
      {/* ============================================== */}

      {!loading &&
        filteredPonds.length > 0 && (
          <div className="
            grid grid-cols-1 gap-4
            md:grid-cols-2 xl:grid-cols-3
          ">
            {filteredPonds.map((pond) => {
              const health =
                getPondHealth(pond);

              const hasAttention =
                health === "NEEDS_ATTENTION";

              const allAttention =
                parameters.every(
                  (parameter) =>
                    getParameterStatus(
                      pond,
                      parameter.key
                    ) === "NEEDS_ATTENTION"
                );

              return (
                <Link
                  key={pond.pond.id}
                  href={`/monitoring/${pond.pond.id}`}
                  aria-label={
                    `Lihat detail kualitas air ${pond.pond.name}`
                  }
                  className="
                    block min-w-0 rounded-xl
                    border border-slate-200
                    bg-white p-4
                    shadow-[0_1px_2px_rgba(15,23,42,0.04)]
                    transition-all duration-200
                    hover:border-blue-300
                    hover:shadow-md
                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-blue-500
                  "
                >

                  {/* POND NAME */}

                  <div className="mb-3">
                    <h3
                      className={`
                        truncate text-[14px]
                        font-bold
                        ${hasAttention
                          ? "text-red-600"
                          : "text-[#282828]"
                        }
                      `}
                    >
                      {pond.pond.name}
                    </h3>
                  </div>

                  {/* METRICS CONTAINER */}

                  <div
                    className={`
                      grid grid-cols-3 divide-x rounded-lg border
                      ${allAttention
                        ? "divide-red-100 border-red-300 bg-red-50/20"
                        : "divide-slate-100 border-slate-100 bg-[#fdfcfc]"
                      }
                    `}
                  >
                    {parameters.map(
                      (parameter) => {
                        const reading =
                          pond.latest[parameter.key];

                        const status =
                          getParameterStatus(
                            pond,
                            parameter.key
                          );

                        return (
                          <div
                            key={parameter.key}
                            className="
                              min-w-0 px-1.5 py-2.5
                              text-center
                            "
                          >

                            {/* PARAMETER NAME */}

                            <p
                              className={`
                                truncate text-[10px]
                                font-medium
                                ${status === "NEEDS_ATTENTION"
                                  ? "text-red-600"
                                  : "text-slate-600"
                                }
                              `}
                            >
                              {parameter.label}
                            </p>

                            {/* VALUE */}

                            <p
                              className={`
                                mt-1 whitespace-nowrap
                                text-[15px] font-bold
                                leading-tight
                                ${status === "NEEDS_ATTENTION"
                                  ? "text-red-600"
                                  : "text-[#292929]"
                                }
                              `}
                            >
                              {formatMeasurement(
                                parameter.key,
                                reading
                              )}
                            </p>

                            {/* STATUS */}

                            <p
                              className={`
                                mt-1 truncate
                                text-[9px] font-semibold
                                ${getStatusColor(status)}
                              `}
                            >
                              {getStatusLabel(
                                status,
                                Boolean(reading)
                              )}
                            </p>

                            {/* MEASUREMENT TIME */}

                            <p className="
                              mt-1 whitespace-nowrap
                              text-[8px] text-slate-500
                            ">
                              {reading
                                ? formatMeasuredAt(
                                  reading.measuredAt
                                )
                                : "Menunggu sensor"}
                            </p>

                          </div>
                        );
                      }
                    )}
                  </div>



                  {/* FEEDER STATUS STRIP */}
                  <div className="
  mt-3 flex min-h-[42px] items-center
  justify-between gap-3 rounded-lg
  border border-slate-100
  bg-[#fdfcfc] px-3 py-2
">
                    <span className="
    truncate text-[11px] font-medium
    text-slate-600
  ">
                      Auto Feeder
                    </span>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-[10px] text-slate-600">
                        {pond.feeder?.measuredAt
                          ? formatMeasuredAt(pond.feeder.measuredAt)
                          : "Belum ada data"}
                      </span>

                      <span className={`text-[10px] font-semibold ${pond.feeder?.value === null ||
                          pond.feeder?.value === undefined
                          ? "text-slate-400"
                          : pond.feeder.value <= 0
                            ? "text-red-600"
                            : "text-green-600"
                        }`}>
                        {pond.feeder?.value === null ||
                          pond.feeder?.value === undefined
                          ? "Belum ada data"
                          : pond.feeder.value <= 0
                            ? "Kosong"
                            : "Terisi " + pond.feeder.value + pond.feeder.unit}
                      </span>
                    </div>
                  </div>

                </Link>
              );
            })}
          </div>
        )}

      {/* ============================================== */}
      {/* EMPTY STATE */}
      {/* ============================================== */}

      {!loading &&
        !error &&
        hasLoaded &&
        filteredPonds.length === 0 && (
          <div className="
            flex min-h-[300px]
            flex-col items-center
            justify-center rounded-xl
            border border-dashed
            border-slate-200 bg-white
            px-5 text-center
          ">
            <div className="
              flex h-14 w-14 items-center
              justify-center rounded-full
              bg-blue-50
            ">
              <Droplets
                size={27}
                className="text-blue-400"
              />
            </div>

            <h3 className="
              mt-4 text-[15px]
              font-semibold text-slate-800
            ">
              {ponds.length === 0
                ? "Belum ada kolam aktif"
                : "Kolam tidak ditemukan"}
            </h3>

            <p className="
              mt-2 max-w-sm text-xs
              leading-relaxed text-slate-500
            ">
              {ponds.length === 0
                ? "Tambahkan kolam terlebih dahulu melalui menu Kelola Kolam untuk mulai melakukan monitoring kualitas air."
                : "Tidak ada kolam yang sesuai dengan pencarian atau filter yang dipilih."}
            </p>

            {ponds.length === 0 && (
              <Link
                href="/ponds"
                className="
                  mt-5 inline-flex items-center
                  gap-2 rounded-lg bg-blue-600
                  px-4 py-2.5 text-xs
                  font-semibold text-white
                  hover:bg-blue-700
                "
              >
                <Plus size={15} />
                Tambah Kolam
              </Link>
            )}
          </div>
        )}

    </div>
  );
}
