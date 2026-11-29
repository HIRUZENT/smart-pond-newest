
"use client";

import { useEffect, useState } from "react";
import {
  RefreshCw,
  Wallet,
  ClipboardList,
  CheckCircle2,
  Clock3,
} from "lucide-react";

type OperationExpense = {
  amount: string | number;
};

type OperationActivity = {
  id: string;
  activityAt: string;
  title: string;
  pond: { name: string };
  status: string;
  expenses: OperationExpense[];
};

type OperationsData = {
  counts: {
    total: number;
    todo: number;
    completed: number;
  };
  totalExpense: string | number;
  activities: OperationActivity[];
};

type OperationsResponse = {
  success: boolean;
  message?: string;
  data: OperationsData;
};

async function fetchOperations(): Promise<OperationsData> {
  const response = await fetch("/api/operations", {
    cache: "no-store",
  });

  const json = (await response.json()) as OperationsResponse;

  if (!response.ok || !json.success) {
    throw new Error(json.message || "Gagal mengambil laporan");
  }

  return json.data;
}

export default function OperationsClient() {
  const [data, setData] = useState<OperationsData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");

    try {
      setData(await fetchOperations());
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Gagal memuat laporan"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    fetchOperations()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e: unknown) => {
        if (active) {
          setError(
            e instanceof Error ? e.message : "Gagal memuat laporan"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const cards = [
    {
      label: "Total Aktivitas",
      value: data?.counts.total ?? 0,
      icon: ClipboardList,
    },
    {
      label: "Untuk Dilakukan",
      value: data?.counts.todo ?? 0,
      icon: Clock3,
    },
    {
      label: "Selesai",
      value: data?.counts.completed ?? 0,
      icon: CheckCircle2,
    },
    {
      label: "Total Pengeluaran",
      value: `Rp ${Number(
        data?.totalExpense ?? 0
      ).toLocaleString("id-ID")}`,
      icon: Wallet,
    },
  ];

  return (
    <div className="space-y-5">

      {/* HEADER */}

      <div className="
        flex items-center justify-between
        rounded-xl border border-[#dce3ed]
        bg-white p-5
      ">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Aktivitas & Biaya Operasional
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Rekap berdasarkan aktivitas, pengeluaran,
            mutasi persediaan, dan eksekusi feeder.
          </p>
        </div>

        <button
          onClick={() => void load()}
          className="
            rounded-lg border border-[#dce3ed]
            bg-white p-2 text-slate-600
            transition hover:bg-slate-50
          "
          title="Muat ulang"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {/* ERROR */}

      {error && (
        <p className="
          rounded-lg border border-red-200
          bg-red-50 p-3 text-sm text-red-700
        ">
          {error}
        </p>
      )}

      {/* STATISTIK */}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="
                rounded-xl border border-[#dce3ed]
                bg-white p-4
              "
            >
              <div className="
                flex items-center justify-between
                text-sm text-slate-500
              ">
                {card.label}

                <Icon
                  size={17}
                  className="text-slate-500"
                />
              </div>

              <div className="
                mt-3 text-2xl font-bold text-slate-900
              ">
                {loading ? "…" : card.value}
              </div>
            </div>
          );
        })}

      </div>

      {/* RIWAYAT AKTIVITAS */}

      <div className="
        overflow-hidden rounded-xl
        border border-[#dce3ed]
        bg-white
      ">

        <div className="border-b border-[#e8edf4] p-5">
          <h2 className="font-semibold text-slate-900">
            Riwayat Aktivitas
          </h2>
        </div>

        <div className="overflow-x-auto">

          <table className="w-full text-sm">

            <thead className="
              bg-slate-50 text-xs
              font-medium uppercase text-slate-500
            ">
              <tr>
                <th className="p-3 text-left">
                  Waktu
                </th>

                <th className="p-3 text-left">
                  Aktivitas
                </th>

                <th className="p-3 text-left">
                  Kolam
                </th>

                <th className="p-3 text-left">
                  Status
                </th>

                <th className="p-3 text-right">
                  Pengeluaran
                </th>
              </tr>
            </thead>

            <tbody>

              {(data?.activities ?? []).map((activity) => (
                <tr
                  key={activity.id}
                  className="
                    border-t border-[#e8edf4]
                    text-slate-600
                    transition hover:bg-slate-50/70
                  "
                >
                  <td className="whitespace-nowrap p-3">
                    {new Date(
                      activity.activityAt
                    ).toLocaleString("id-ID")}
                  </td>

                  <td className="p-3">
                    {activity.title}
                  </td>

                  <td className="p-3">
                    {activity.pond.name}
                  </td>

                  <td className="p-3">
                    {activity.status}
                  </td>

                  <td className="whitespace-nowrap p-3 text-right">
                    Rp{" "}
                    {activity.expenses
                      .reduce(
                        (sum, expense) =>
                          sum + Number(expense.amount),
                        0
                      )
                      .toLocaleString("id-ID")}
                  </td>
                </tr>
              ))}

              {!loading &&
                (data?.activities.length ?? 0) === 0 && (
                  <tr className="border-t border-[#e8edf4]">
                    <td
                      colSpan={5}
                      className="
                        p-8 text-center
                        text-slate-400
                      "
                    >
                      Belum ada aktivitas pada periode ini.
                    </td>
                  </tr>
                )}

            </tbody>

          </table>

        </div>

        {/* FOOTER TABEL */}

        <div className="
          border-t border-[#e8edf4]
          px-4 py-3 text-xs text-slate-500
        ">
          {loading
            ? "Memuat data..."
            : `${data?.activities.length ?? 0} data ditampilkan`}
        </div>

      </div>

    </div>
  );
}
