import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(_request: NextRequest, { params }: Ctx) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const recipient = await prisma.reminderRecipient.findFirst({ where: { id, userId: auth.context.user.id } });
  if (!recipient) return apiError("Notifikasi tidak ditemukan.", 404);
  const data = await prisma.reminderRecipient.update({ where: { id }, data: { readAt: recipient.readAt ?? new Date() } });
  return NextResponse.json({ success: true, data });
}
