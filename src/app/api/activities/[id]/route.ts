import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const data = await prisma.operationalActivity.findUnique({
    where: { id },
    include: {
      pond: true, createdBy: { select: { id: true, name: true } },
      assignedTo: { select: { id: true, name: true } },
      performedBy: { select: { id: true, name: true } },
      expenses: true,
      inventoryMovements: { include: { item: true } },
      statusHistory: { include: { changedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } },
      feederExecution: true,
    },
  });
  if (!data) return apiError("Aktivitas tidak ditemukan.", 404);
  return NextResponse.json({ success: true, data });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const existing = await prisma.operationalActivity.findUnique({ where: { id } });
  if (!existing) return apiError("Aktivitas tidak ditemukan.", 404);
  const nextStatus = body?.status;
  if (nextStatus !== undefined && !["TODO", "IN_PROGRESS", "COMPLETED"].includes(nextStatus)) return apiError("Status aktivitas tidak valid.");
  const data = await prisma.$transaction(async (tx) => {
    const updated = await tx.operationalActivity.update({
      where: { id },
      data: {
        ...(body?.title !== undefined ? { title: String(body.title).trim() } : {}),
        ...(body?.instruction !== undefined ? { instruction: String(body.instruction) || null } : {}),
        ...(body?.description !== undefined ? { description: String(body.description) || null } : {}),
        ...(body?.actionTaken !== undefined ? { actionTaken: String(body.actionTaken) || null } : {}),
        ...(body?.result !== undefined ? { result: String(body.result) || null } : {}),
        ...(body?.assignedToId !== undefined ? { assignedToId: body.assignedToId || null } : {}),
        ...(nextStatus !== undefined ? {
          status: nextStatus,
          performedById: nextStatus === "COMPLETED" ? auth.context.user.id : existing.performedById,
          performedAt: nextStatus === "COMPLETED" ? new Date() : existing.performedAt,
          completedAt: nextStatus === "COMPLETED" ? new Date() : null,
        } : {}),
      },
    });
    if (nextStatus !== undefined && nextStatus !== existing.status) {
      await tx.activityStatusHistory.create({
        data: { activityId: id, fromStatus: existing.status, toStatus: nextStatus, note: body?.statusNote || null, changedById: auth.context.user.id },
      });
    }
    await tx.auditLog.create({
      data: { actorId: auth.context.user.id, action: "UPDATE_ACTIVITY", entityType: "OPERATIONAL_ACTIVITY", entityId: id },
    });
    return updated;
  });
  return NextResponse.json({ success: true, data });
}
