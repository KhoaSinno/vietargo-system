import { NextResponse } from "next/server";
import { z } from "zod";
import { logSecurityEvent } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";
import { isStorageConfigured, uploadSanitizedPhotoBuffer } from "@/lib/storage";
import { MAX_IMAGE_UPLOAD_BYTES, validateAndSanitizeImage } from "@/lib/upload-validator";

const uploadMetaSchema = z.object({
  shipmentId: z.string().trim().min(1).max(64),
  containerSeqNo: z.coerce.number().int().min(1).max(50),
  slotIndex: z.coerce.number().int().min(1).max(199),
});

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  const rl = checkRateLimit(auth.session.userId, RATE_LIMITS.MEDIA_UPLOAD);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  if (!isStorageConfigured()) {
    return NextResponse.json(
      { error: "Chưa cấu hình Cloudflare R2 / S3 storage." },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const parsedMeta = uploadMetaSchema.safeParse({
      shipmentId: formData.get("shipmentId"),
      containerSeqNo: formData.get("containerSeqNo"),
      slotIndex: formData.get("slotIndex"),
    });

    if (!parsedMeta.success || !(file instanceof File)) {
      return NextResponse.json({ error: "Dữ liệu tải ảnh không hợp lệ." }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Dung lượng ảnh vượt quá giới hạn 10 MB." },
        { status: 413 }
      );
    }

    if (isDatabaseConfigured()) {
      const shipment = await prisma.shipment.findUnique({
        where: { id: parsedMeta.data.shipmentId },
        select: { id: true },
      });
      if (!shipment) {
        return NextResponse.json({ error: "Không tìm thấy hồ sơ CONT." }, { status: 404 });
      }
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const sanitized = await validateAndSanitizeImage(rawBuffer);

    const uploaded = await uploadSanitizedPhotoBuffer({
      shipmentId: parsedMeta.data.shipmentId,
      containerSeqNo: parsedMeta.data.containerSeqNo,
      slotIndex: parsedMeta.data.slotIndex,
      buffer: sanitized.buffer,
      contentType: sanitized.mime,
      ext: sanitized.ext,
    });

    await logSecurityEvent({
      action: "MEDIA_UPLOADED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      targetType: "Shipment",
      targetId: parsedMeta.data.shipmentId,
      request,
      metadata: {
        containerSeqNo: parsedMeta.data.containerSeqNo,
        slotIndex: parsedMeta.data.slotIndex,
        mime: sanitized.mime,
        bytes: sanitized.buffer.length,
      },
    });

    return NextResponse.json(uploaded, { status: 200 });
  } catch (err) {
    console.error("[POST /api/media/upload]", err);
    await logSecurityEvent({
      action: "MEDIA_UPLOAD_REJECTED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      request,
    });
    return NextResponse.json(
      { error: "Tệp ảnh không hợp lệ hoặc không thể xử lý." },
      { status: 400 }
    );
  }
}
