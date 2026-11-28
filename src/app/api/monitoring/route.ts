import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

const parameters = ["PH", "TEMPERATURE", "TDS"] as const;

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const pondId = request.nextUrl.searchParams.get("pondId");
  const fromParam = request.nextUrl.searchParams.get("from");
  const toParam = request.nextUrl.searchParams.get("to");
  const from = fromParam ? new Date(fromParam) : new Date(Date.now() - 24 * 60 * 60 * 1000);
  const to = toParam ? new Date(toParam) : new Date();
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    return apiError("Rentang waktu tidak valid.");
  }

  const ponds = await prisma.pond.findMany({
    where: { isActive: true, ...(pondId ? { id: pondId } : {}) },
    include: { devices: { where: { type: "SENSOR", isActive: true }, select: { id: true, name: true, deviceCode: true, lastSeenAt: true } } },
    orderBy: { name: "asc" },
  });

  const summaries = await Promise.all(ponds.map(async (pond) => {
    const latest = await Promise.all(parameters.map(async (parameter) => {
      const reading = await prisma.waterQualityReading.findFirst({
        where: { pondId: pond.id, parameter },
        orderBy: [{ measuredAt: "desc" }, { receivedAt: "desc" }],
      });
      return [parameter, reading] as const;
    }));
    const history = await prisma.waterQualityReading.findMany({
      where: { pondId: pond.id, measuredAt: { gte: from, lte: to } },
      orderBy: { measuredAt: "asc" },
      take: 3000,
    });
    const rules = await prisma.reminderRule.findMany({
      where: { pondId: pond.id, triggerType: "WATER_QUALITY", isActive: true },
      select: { parameter: true, minimumValue: true, maximumValue: true },
    });
    const latestObject = Object.fromEntries(latest.map(([key, value]) => [key, value])) as Record<string, any>;

    const status = Object.fromEntries(
      parameters.map((parameter) => {
        const reading = latestObject[parameter];

        const parameterRules = rules.filter(
          (rule) => rule.parameter === parameter
        );

        if (
          !reading ||
          parameterRules.length === 0 ||
          parameterRules.every(
            (rule) =>
              rule.minimumValue === null &&
              rule.maximumValue === null
          )
        ) {
          return [parameter, "NOT_CONFIGURED"];
        }

        const value = Number(reading.value);

        const outOfRange = parameterRules.some((rule) => {
          const below =
            rule.minimumValue !== null &&
            value < Number(rule.minimumValue);

          const above =
            rule.maximumValue !== null &&
            value > Number(rule.maximumValue);

          return below || above;
        });

        return [
          parameter,
          outOfRange ? "NEEDS_ATTENTION" : "NORMAL",
        ];
      })
    );

    return {
      pond: { id: pond.id, name: pond.name, description: pond.description },
      devices: pond.devices,
      latest: latestObject,
      status,
      history,
    };
  }));

  return NextResponse.json({ success: true, data: summaries, period: { from, to } });
}
