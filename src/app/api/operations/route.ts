import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";
import type { Prisma } from "@/generated/prisma/client";

const STATUSES = ["TODO", "IN_PROGRESS", "COMPLETED"] as const;
const ACTIVITY_TYPES = ["FEEDING", "WATER_CHANGE", "WATER_ADDITION", "AERATOR_USE", "POND_CLEANING", "WATER_QUALITY_CHECK", "PROBIOTIC_TREATMENT", "FOLLOW_UP", "INVENTORY_ADJUSTMENT", "OTHER"] as const;

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const fromRaw = params.get("from");
  const toRaw = params.get("to");
  const from = fromRaw ? new Date(fromRaw) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const to = toRaw ? new Date(toRaw) : new Date();
  const pondId = params.get("pondId")?.trim() || "";
  const status = params.get("status") || "";
  const activityType = params.get("activityType") || "";
  const search = params.get("search")?.trim() || "";

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return apiError("Periode laporan tidak valid.");
  if (status && !STATUSES.includes(status as (typeof STATUSES)[number])) return apiError("Filter status tidak valid.");
  if (activityType && !ACTIVITY_TYPES.includes(activityType as (typeof ACTIVITY_TYPES)[number])) return apiError("Filter jenis aktivitas tidak valid.");

  const where: Prisma.OperationalActivityWhereInput = {
    activityAt: { gte: from, lte: to },
    ...(pondId ? { pondId } : {}),
    ...(status ? { status: status as (typeof STATUSES)[number] } : {}),
    ...(activityType ? { activityType: activityType as (typeof ACTIVITY_TYPES)[number] } : {}),
    ...(search ? { OR: [
      { title: { contains: search } },
      { description: { contains: search } },
      { pond: { is: { name: { contains: search } } } },
    ] } : {}),
  };

  const [activities, expenses, movements, feederExecutions] = await Promise.all([
    prisma.operationalActivity.findMany({
      where,
      include: {
        pond: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, name: true } },
        performedBy: { select: { id: true, name: true } },
        responsibleDevice: { select: { id: true, name: true, type: true } },
        expenses: true,
        inventoryMovements: { include: { item: { select: { name: true, unit: true } } } },
        feederExecution: true,
      },
      orderBy: { activityAt: "desc" },
      take: 500,
    }),
    prisma.activityExpense.aggregate({ where: { activity: { is: where } }, _sum: { amount: true }, _count: true }),
    prisma.inventoryMovement.findMany({
      where: { occurredAt: { gte: from, lte: to }, ...(pondId ? { activity: { is: { pondId } } } : {}) },
      include: { item: { select: { name: true, unit: true } }, activity: { select: { title: true, pond: { select: { name: true } } } } },
      orderBy: { occurredAt: "desc" }, take: 500,
    }),
    prisma.feederExecution.findMany({ where: { requestedAt: { gte: from, lte: to }, ...(pondId ? { pondId } : {}) }, orderBy: { requestedAt: "desc" }, take: 200 }),
  ]);

  const counts = {
    total: activities.length,
    todo: activities.filter((activity) => activity.status === "TODO").length,
    inProgress: activities.filter((activity) => activity.status === "IN_PROGRESS").length,
    completed: activities.filter((activity) => activity.status === "COMPLETED").length,
  };

  return NextResponse.json({
    success: true,
    data: { activities, expenses, movements, feederExecutions, counts, totalExpense: Number(expenses._sum.amount ?? 0) },
    period: { from: from.toISOString(), to: to.toISOString() },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
