import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const fromParam = request.nextUrl.searchParams.get("from");
  const toParam = request.nextUrl.searchParams.get("to");
  const from = fromParam ? new Date(fromParam) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const to = toParam ? new Date(toParam) : new Date();
  const pondId = request.nextUrl.searchParams.get("pondId");
  const where = { activityAt: { gte: from, lte: to }, ...(pondId ? { pondId } : {}) };

  const [activities, expenses, movements, feederExecutions] = await Promise.all([
    prisma.operationalActivity.findMany({
      where,
      include: { pond: { select: { id: true, name: true } }, createdBy: { select: { name: true } }, expenses: true, inventoryMovements: { include: { item: { select: { name: true, unit: true } } } }, feederExecution: true },
      orderBy: { activityAt: "desc" },
      take: 500,
    }),
    prisma.activityExpense.aggregate({ where: { activity: { is: { ...where } } }, _sum: { amount: true }, _count: true }),
    prisma.inventoryMovement.findMany({ where: { occurredAt: { gte: from, lte: to }, ...(pondId ? { activity: { is: { pondId } } } : {}) }, include: { item: { select: { name: true, unit: true } }, activity: { select: { title: true, pond: { select: { name: true } } } } }, orderBy: { occurredAt: "desc" }, take: 500 }),
    prisma.feederExecution.findMany({ where: { requestedAt: { gte: from, lte: to }, ...(pondId ? { pondId } : {}) }, orderBy: { requestedAt: "desc" }, take: 200 }),
  ]);

  const counts = {
    total: activities.length,
    todo: activities.filter((a) => a.status === "TODO").length,
    inProgress: activities.filter((a) => a.status === "IN_PROGRESS").length,
    completed: activities.filter((a) => a.status === "COMPLETED").length,
  };
  return NextResponse.json({
    success: true,
    data: { activities, expenses, movements, feederExecutions, counts, totalExpense: Number(expenses._sum.amount ?? 0) },
    period: { from, to },
  });
}
