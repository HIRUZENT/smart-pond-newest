import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { apiError } from "@/lib/api-response";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export async function POST(request: NextRequest, { params }: RouteContext) {
  const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);
  if (!auth.ok) return auth.response;

  const { id: activityId } = await params;
  const formData = await request.formData();
  const file = formData.get("file");
  const inventoryMovementId = String(formData.get("inventoryMovementId") ?? "").trim();

  if (!(file instanceof File)) return apiError("Pilih file bukti atau lampiran terlebih dahulu.");
  if (!inventoryMovementId) return apiError("Lampiran harus terhubung dengan baris barang.");
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
    return apiError("Ukuran file harus lebih dari 0 dan maksimal 5 MB.");
  }
  const extension = ALLOWED_TYPES[file.type];
  if (!extension) return apiError("Format lampiran harus JPG, PNG, WEBP, atau PDF.");

  const movement = await prisma.inventoryMovement.findFirst({
    where: { id: inventoryMovementId, activityId },
    select: { id: true },
  });
  if (!movement) return apiError("Baris mutasi barang tidak ditemukan pada aktivitas ini.", 404);

  const safeActivityId = activityId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeActivityId) return apiError("ID aktivitas tidak valid.");
  const directory = path.join(process.cwd(), "storage", "activity-attachments", safeActivityId);
  const fileName = `${randomUUID()}${extension}`;
  const absolutePath = path.join(directory, fileName);
  const storageKey = `${safeActivityId}/${fileName}`;

  try {
    await mkdir(directory, { recursive: true });
    await writeFile(absolutePath, Buffer.from(await file.arrayBuffer()), { flag: "wx" });
    const attachment = await prisma.activityAttachment.create({
      data: {
        activityId,
        inventoryMovementId,
        originalFileName: file.name.slice(0, 255),
        storageKey,
        mimeType: file.type,
        sizeBytes: BigInt(file.size),
        storageProvider: "LOCAL",
        uploadedById: auth.context.user.id,
      },
      select: {
        id: true,
        originalFileName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ success: true, data: { ...attachment, sizeBytes: attachment.sizeBytes.toString() } }, { status: 201 });
  } catch (error) {
    await unlink(absolutePath).catch(() => undefined);
    console.error("UPLOAD_ACTIVITY_ATTACHMENT", error);
    return apiError("Gagal menyimpan lampiran.", 500);
  }
}
