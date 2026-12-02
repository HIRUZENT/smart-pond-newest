import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;
  const unreadOnly = request.nextUrl.searchParams.get("unread") === "true";
  const data = await prisma.reminderRecipient.findMany({
    where: { userId: auth.context.user.id, ...(unreadOnly ? { readAt: null } : {}) },
    include: {
      event: {
        include: {
          pond: { select: { id: true, name: true } },
          rule: { select: { name: true } },
          activity: { select: { id: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return NextResponse.json({ success: true, data });
}
