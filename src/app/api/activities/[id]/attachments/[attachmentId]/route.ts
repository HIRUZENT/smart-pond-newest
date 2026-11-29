import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; attachmentId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id: activityId, attachmentId } = await params;
  const attachment = await prisma.activityAttachment.findFirst({
    where: { id: attachmentId, activityId },
    select: { originalFileName: true, storageKey: true, mimeType: true },
  });
  if (!attachment) return apiError("Lampiran tidak ditemukan.", 404);

  const storageRoot = path.resolve(process.cwd(), "storage", "activity-attachments");
  const absolutePath = path.resolve(storageRoot, attachment.storageKey);
  if (!absolutePath.startsWith(`${storageRoot}${path.sep}`)) {
    return apiError("Lokasi lampiran tidak valid.", 400);
  }

  try {
    const bytes = await readFile(absolutePath);
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(attachment.originalFileName)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return apiError("File lampiran tidak tersedia pada penyimpanan lokal.", 404);
  }
}
