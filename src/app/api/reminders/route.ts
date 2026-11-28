
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

const TRIGGER_TYPES = [
  "WATER_QUALITY",
  "DEVICE_METRIC",
  "MAINTENANCE_SCHEDULE",
  "INVENTORY_LOW",
] as const;

const ACTION_MODES = [
  "MANUAL",
  "AUTOMATIC",
  "BOTH",
] as const;

const PARAMETERS = [
  "PH",
  "TEMPERATURE",
  "TDS",
] as const;

type ReminderConditionInput = {
  source?: string;
  parameter?: string;
  deviceId?: string;
  metricKey?: string;
  operator: string;
  value: number | string;
  upperValue?: number | string | null;
  unit?: string;
};

type ReminderConditionGroupInput = {
  label?: string | null;
  logicOperator?: string;
  conditions: ReminderConditionInput[];
};

function optionalNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : NaN;
}

// ======================================================
// GET: DAFTAR ATURAN PENGINGAT
// ======================================================

export async function GET() {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) return auth.response;

  try {
    const data = await prisma.reminderRule.findMany({
      include: {
        pond: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },

        triggerItem: {
          select: {
            id: true,
            name: true,
            unit: true,
            currentStock: true,
            minimumStock: true,
          },
        },

        feederDevice: {
          select: {
            id: true,
            name: true,
            deviceCode: true,
            isActive: true,
          },
        },

        feedItem: {
          select: {
            id: true,
            name: true,
            unit: true,
            currentStock: true,
          },
        },

        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        conditionGroups: {
          include: {
            conditions: true,
          },
          orderBy: {
            groupOrder: "asc",
          },
        },

        inventoryActions: {
          include: {
            item: {
              select: {
                id: true,
                name: true,
                unit: true,
              },
            },
          },
        },

        _count: {
          select: {
            events: true,
          },
        },
      },

      orderBy: [
        { createdAt: "desc" },
        { name: "asc" },
      ],
    });

    return NextResponse.json({
      success: true,
      data,
    });

  } catch (error) {
    console.error("GET_REMINDERS_ERROR:", error);

    return apiError(
      "Gagal mengambil daftar pengingat.",
      500
    );
  }
}

// ======================================================
// POST: TAMBAH ATURAN PENGINGAT
// ======================================================

export async function POST(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

  if (!auth.ok) return auth.response;

  try {
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return apiError("Payload pengingat tidak valid.");
    }

    const name = String(body.name ?? "").trim();

    const maintenanceTask =
      String(body.maintenanceTask ?? "").trim();

    const triggerType = String(body.triggerType ?? "");

    const actionMode = String(
      body.actionMode ?? "MANUAL"
    );

    if (!name) {
      return apiError("Nama pengingat wajib diisi.");
    }

    if (!maintenanceTask) {
      return apiError("Aktivitas atau tindakan wajib diisi.");
    }

    if (
      !TRIGGER_TYPES.includes(
        triggerType as typeof TRIGGER_TYPES[number]
      )
    ) {
      return apiError("Jenis pemicu tidak valid.");
    }

    if (
      !ACTION_MODES.includes(
        actionMode as typeof ACTION_MODES[number]
      )
    ) {
      return apiError("Mode tindakan tidak valid.");
    }

    const pondId = body.pondId
      ? String(body.pondId)
      : null;

    const assignedToId = body.assignedToId
      ? String(body.assignedToId)
      : null;

    const triggerItemId = body.triggerItemId
      ? String(body.triggerItemId)
      : null;

    const feederDeviceId = body.feederDeviceId
      ? String(body.feederDeviceId)
      : null;

    const feedItemId = body.feedItemId
      ? String(body.feedItemId)
      : null;

    // ----------------------------------------------
    // VALIDASI KOLOM
    // ----------------------------------------------

    if (
      triggerType === "WATER_QUALITY" ||
      triggerType === "MAINTENANCE_SCHEDULE"
    ) {
      if (!pondId) {
        return apiError("Kolam wajib dipilih.");
      }

      const pond = await prisma.pond.findFirst({
        where: {
          id: pondId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!pond) {
        return apiError(
          "Kolam tidak ditemukan atau tidak aktif.",
          404
        );
      }
    }

    // ----------------------------------------------
    // VALIDASI PETUGAS
    // ----------------------------------------------

    if (assignedToId) {
      const user = await prisma.user.findFirst({
        where: {
          id: assignedToId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!user) {
        return apiError(
          "Petugas tidak ditemukan atau tidak aktif.",
          404
        );
      }
    }

    // ----------------------------------------------
    // VALIDASI WATER QUALITY
    // ----------------------------------------------

    let minimumValue = optionalNumber(body.minimumValue);
    let maximumValue = optionalNumber(body.maximumValue);

    if (triggerType === "WATER_QUALITY") {
      if (
        !PARAMETERS.includes(
          body.parameter as typeof PARAMETERS[number]
        )
      ) {
        return apiError("Parameter kualitas air tidak valid.");
      }

      if (
        minimumValue === null &&
        maximumValue === null
      ) {
        return apiError(
          "Minimal satu nilai ambang batas wajib diisi."
        );
      }

      if (
        Number.isNaN(minimumValue) ||
        Number.isNaN(maximumValue)
      ) {
        return apiError("Nilai ambang batas harus berupa angka.");
      }

      if (
        minimumValue !== null &&
        maximumValue !== null &&
        minimumValue >= maximumValue
      ) {
        return apiError(
          "Batas minimum harus lebih kecil daripada batas maksimum."
        );
      }
    } else {
      minimumValue = null;
      maximumValue = null;
    }

    // ----------------------------------------------
    // VALIDASI JADWAL
    // ----------------------------------------------

    let scheduledAt: Date | null = null;

    if (body.scheduledAt) {
      scheduledAt = new Date(String(body.scheduledAt));

      if (Number.isNaN(scheduledAt.getTime())) {
        return apiError("Tanggal jadwal tidak valid.");
      }
    }

    if (triggerType === "MAINTENANCE_SCHEDULE") {
      if (!scheduledAt) {
        return apiError("Tanggal dan waktu jadwal wajib diisi.");
      }
    }

    const repeatIntervalMinutes =
      body.repeatIntervalMinutes === null ||
        body.repeatIntervalMinutes === undefined ||
        body.repeatIntervalMinutes === ""
        ? null
        : Number(body.repeatIntervalMinutes);

    if (
      repeatIntervalMinutes !== null &&
      (
        !Number.isInteger(repeatIntervalMinutes) ||
        repeatIntervalMinutes <= 0
      )
    ) {
      return apiError("Interval pengulangan tidak valid.");
    }

    // ----------------------------------------------
    // VALIDASI STOK
    // ----------------------------------------------

    if (triggerType === "INVENTORY_LOW") {
      if (!triggerItemId) {
        return apiError("Barang pemicu stok wajib dipilih.");
      }

      const item = await prisma.inventoryItem.findFirst({
        where: {
          id: triggerItemId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!item) {
        return apiError(
          "Barang tidak ditemukan atau tidak aktif.",
          404
        );
      }
    }

    // ----------------------------------------------
    // VALIDASI FEEDER
    // ----------------------------------------------

    let throwCount: number | null = null;

    if (actionMode !== "MANUAL") {
      if (
        !feederDeviceId ||
        !feedItemId
      ) {
        return apiError(
          "Perangkat feeder dan barang pakan wajib dipilih."
        );
      }

      throwCount = Number(body.throwCount);

      if (
        !Number.isInteger(throwCount) ||
        throwCount <= 0
      ) {
        return apiError("Jumlah lemparan feeder tidak valid.");
      }

      const [feeder, feedItem] = await Promise.all([
        prisma.device.findFirst({
          where: {
            id: feederDeviceId,
            type: "FEEDER",
            isActive: true,
            ...(pondId ? { pondId } : {}),
          },
          select: { id: true },
        }),

        prisma.inventoryItem.findFirst({
          where: {
            id: feedItemId,
            isActive: true,
          },
          select: { id: true },
        }),
      ]);

      if (!feeder || !feedItem) {
        return apiError(
          "Perangkat feeder atau barang pakan tidak valid."
        );
      }
    }

    // ----------------------------------------------
    // DEVICE METRIC CONDITIONS
    // ----------------------------------------------

    let nestedGroups: Record<string, unknown>[] = [];

    if (triggerType === "DEVICE_METRIC") {
      const groups: ReminderConditionGroupInput[] =
        Array.isArray(body.conditionGroups)
          ? body.conditionGroups as ReminderConditionGroupInput[]
          : [];

      if (groups.length === 0) {
        return apiError(
          "Kondisi telemetri perangkat wajib dikonfigurasi."
        );
      }

      const validOperators = [
        "LT",
        "LTE",
        "GT",
        "GTE",
        "EQ",
        "NEQ",
        "BETWEEN",
        "OUTSIDE_RANGE",
      ];

      for (const group of groups) {
        if (
          !Array.isArray(group.conditions) ||
          group.conditions.length === 0
        ) {
          return apiError(
            "Setiap grup harus memiliki minimal satu kondisi."
          );
        }

        for (const condition of group.conditions) {
          if (
            !validOperators.includes(condition.operator) ||
            !Number.isFinite(Number(condition.value))
          ) {
            return apiError(
              "Konfigurasi kondisi telemetri tidak valid."
            );
          }

          if (
            condition.source === "DEVICE_TELEMETRY" &&
            (!condition.deviceId || !condition.metricKey)
          ) {
            return apiError(
              "Perangkat dan metric key wajib diisi."
            );
          }

          if (
            condition.source === "WATER_QUALITY" &&
            !PARAMETERS.includes(
              condition.parameter as typeof PARAMETERS[number]
            )
          ) {
            return apiError(
              "Parameter kondisi tidak valid."
            );
          }
        }
      }

      nestedGroups = groups.map(
        (group: ReminderConditionGroupInput, index: number) => ({
          label: group.label
            ? String(group.label)
            : null,

          groupOrder: index + 1,

          logicOperator:
            group.logicOperator === "OR" ? "OR" : "AND",

          conditions: {
            create: group.conditions.map(
              (condition: Record<string, unknown>) => ({
                source:
                  condition.source === "DEVICE_TELEMETRY"
                    ? "DEVICE_TELEMETRY"
                    : "WATER_QUALITY",

                parameter:
                  condition.parameter || null,

                deviceId:
                  condition.deviceId
                    ? String(condition.deviceId)
                    : null,

                metricKey:
                  String(condition.metricKey ?? ""),

                operator: condition.operator,

                value: Number(condition.value),

                upperValue:
                  condition.upperValue === null ||
                    condition.upperValue === undefined ||
                    condition.upperValue === ""
                    ? null
                    : Number(condition.upperValue),

                unit: condition.unit
                  ? String(condition.unit)
                  : null,
              })
            ),
          },
        })
      );
    }

    // ----------------------------------------------
    // CREATE
    // ----------------------------------------------

    const data = await prisma.reminderRule.create({
      data: {
        name,

        triggerType:
          triggerType as typeof TRIGGER_TYPES[number],

        pondId,

        parameter:
          triggerType === "WATER_QUALITY"
            ? body.parameter
            : null,

        minimumValue,
        maximumValue,

        triggerItemId:
          triggerType === "INVENTORY_LOW"
            ? triggerItemId
            : null,

        maintenanceTask,

        scheduledAt:
          triggerType === "MAINTENANCE_SCHEDULE"
            ? scheduledAt
            : null,

        scheduleTimezone:
          triggerType === "MAINTENANCE_SCHEDULE"
            ? String(body.scheduleTimezone ?? "Asia/Jakarta")
            : null,

        repeatIntervalMinutes:
          triggerType === "MAINTENANCE_SCHEDULE"
            ? repeatIntervalMinutes
            : null,

        nextRunAt:
          triggerType === "MAINTENANCE_SCHEDULE"
            ? scheduledAt
            : null,

        actionMode:
          actionMode as typeof ACTION_MODES[number],

        instruction: body.instruction
          ? String(body.instruction)
          : null,

        assignedToId,

        feederDeviceId:
          actionMode !== "MANUAL"
            ? feederDeviceId
            : null,

        feedItemId:
          actionMode !== "MANUAL"
            ? feedItemId
            : null,

        throwCount:
          actionMode !== "MANUAL"
            ? throwCount
            : null,

        conditionGroups:
          nestedGroups.length > 0
            ? {
              create: nestedGroups as never,
            }
            : undefined,

        isActive: true,

        plannedIterationCount: 1,

        createdById: auth.context.user.id,
      },

      include: {
        pond: true,
        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        _count: {
          select: { events: true },
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Pengingat berhasil dibuat.",
        data,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("CREATE_REMINDER_ERROR:", error);

    return apiError(
      "Terjadi kesalahan saat menyimpan pengingat.",
      500
    );
  }
}
