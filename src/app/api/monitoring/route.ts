
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import { getPondWaterQualityThresholds } from "@/lib/water-quality-thresholds";

// ======================================================
// TYPES & CONSTANTS
// ======================================================

const parameters = [
  "PH",
  "TEMPERATURE",
  "TDS",
] as const;

type Parameter = (typeof parameters)[number];

type ParameterStatus =
  | "NORMAL"
  | "NEEDS_ATTENTION"
  | "NOT_CONFIGURED";

const DEFAULT_PERIOD_HOURS = 24;

// ======================================================
// GET MONITORING
// ======================================================

export async function GET(request: NextRequest) {
  const auth = await authorizeApi([
    "ADMIN",
    "PENGELOLA",
  ]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    // ==================================================
    // 1. GET QUERY PARAMETERS
    // ==================================================

    const searchParams = request.nextUrl.searchParams;

    const pondId = searchParams.get("pondId");
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");

    const now = new Date();

    const to = toParam
      ? new Date(toParam)
      : now;

    const from = fromParam
      ? new Date(fromParam)
      : new Date(
          to.getTime() -
            DEFAULT_PERIOD_HOURS * 60 * 60 * 1000
        );

    const sevenDayCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    if (
      Number.isNaN(from.getTime()) ||
      Number.isNaN(to.getTime()) ||
      from > to ||
      from < sevenDayCutoff ||
      to > new Date(now.getTime() + 60_000)
    ) {
      return apiError(
        "Rentang waktu tidak valid."
      );
    }

    // ==================================================
    // 2. GET ACTIVE PONDS
    // ==================================================

    const ponds = await prisma.pond.findMany({
      where: {
        isActive: true,

        ...(pondId
          ? {
              id: pondId,
            }
          : {}),
      },

      include: {
        devices: {
          where: {
            type: "SENSOR",
            isActive: true,
          },

          select: {
            id: true,
            name: true,
            deviceCode: true,
            lastSeenAt: true,
          },
        },
      },

      orderBy: {
        name: "asc",
      },
    });

    // ==================================================
    // 3. PROCESS EACH POND
    // ==================================================

    const summaries = await Promise.all(
      ponds.map(async (pond) => {
        // ==============================================
        // GET LATEST READINGS
        // ==============================================

        const [latest, history, thresholds] =
          await Promise.all([
            Promise.all(
              parameters.map(async (parameter) => {
                const reading =
                  await prisma.waterQualityReading.findFirst({
                    where: {
                      pondId: pond.id,
                      parameter,
                      measuredAt: { gte: sevenDayCutoff },
                    },

                    orderBy: [
                      {
                        measuredAt: "desc",
                      },
                      {
                        receivedAt: "desc",
                      },
                    ],
                  });

                return [parameter, reading] as const;
              })
            ),

            // ==========================================
            // GET HISTORY
            // ==========================================

            prisma.waterQualityReading.findMany({
              where: {
                pondId: pond.id,

                measuredAt: {
                  gte: from,
                  lte: to,
                },
              },

              orderBy: {
                measuredAt: "asc",
              },

              take: 35000,
            }),

            // ==========================================
            // GET ACTIVE THRESHOLD RULES
            // ==========================================

            getPondWaterQualityThresholds(pond.id),
          ]);

        // ==============================================
        // 4. MAP LATEST READINGS
        // ==============================================

        type LatestReading =
          (typeof latest)[number][1];

        const latestObject: Record<
          Parameter,
          LatestReading
        > = {
          PH:
            latest.find(
              ([key]) => key === "PH"
            )?.[1] ?? null,

          TEMPERATURE:
            latest.find(
              ([key]) => key === "TEMPERATURE"
            )?.[1] ?? null,

          TDS:
            latest.find(
              ([key]) => key === "TDS"
            )?.[1] ?? null,
        };

        // ==============================================
        // 5. INITIALIZE STATUS
        // ==============================================

        const status: Record<
          Parameter,
          ParameterStatus
        > = {
          PH: "NOT_CONFIGURED",
          TEMPERATURE: "NOT_CONFIGURED",
          TDS: "NOT_CONFIGURED",
        };

        // ==============================================
        // 6. THRESHOLDS FROM THE SAME IF-3 RULE CONFIG
        // ==============================================

        // ==============================================
        // 7. EVALUATE CURRENT READINGS
        // ==============================================

        for (const parameter of parameters) {
          const reading = latestObject[parameter];
          const threshold = thresholds[parameter];

          if (!reading || !threshold.isConfigured || threshold.isConflict) {
            status[parameter] = "NOT_CONFIGURED";
            continue;
          }

          const value = Number(reading.value);
          if (!Number.isFinite(value)) {
            status[parameter] = "NOT_CONFIGURED";
            continue;
          }

          const belowMinimum = threshold.minimumValue !== null && value < threshold.minimumValue;
          const aboveMaximum = threshold.maximumValue !== null && value > threshold.maximumValue;
          status[parameter] = belowMinimum || aboveMaximum ? "NEEDS_ATTENTION" : "NORMAL";
        }

        // ==============================================
        // 8. OVERALL POND STATUS
        // ==============================================

        const parameterStatuses =
          Object.values(status);

        const overallStatus: ParameterStatus =
          parameterStatuses.includes(
            "NEEDS_ATTENTION"
          )
            ? "NEEDS_ATTENTION"
            : parameterStatuses.every(
                  (item) => item === "NORMAL"
                )
              ? "NORMAL"
              : "NOT_CONFIGURED";

        // ==============================================
        // 9. RETURN POND SUMMARY
        // ==============================================

        return {
          pond: {
            id: pond.id,
            name: pond.name,
            description: pond.description,
          },

          devices: pond.devices,

          latest: latestObject,

          status,

          thresholds,

          overallStatus,

          history,
        };
      })
    );

    // ==================================================
    // 10. RESPONSE
    // ==================================================

    return NextResponse.json(
      {
        success: true,

        data: summaries,

        period: {
          from: from.toISOString(),
          to: to.toISOString(),
        },

        updatedAt: new Date().toISOString(),
      },

      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "[MONITORING_GET_ERROR]",
      error
    );

    return apiError(
      "Gagal mengambil data monitoring kualitas air.",
      500
    );
  }
}
