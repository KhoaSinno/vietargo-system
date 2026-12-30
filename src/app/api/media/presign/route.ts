import { NextResponse } from "next/server";
import { presignPhotoSchema } from "@/contracts/schemas";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";
import { createPresignedPhotoUpload, isStorageConfigured } from "@/lib/storage";

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "STAFF"]);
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
    const body = await request.json();
    const parsed = presignPhotoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Thông số upload không hợp lệ" },
        { status: 400 }
      );
    }

    if (isDatabaseConfigured()) {
      const shipment = await prisma.shipment.findUnique({
        where: { id: parsed.data.shipmentId },
        select: { id: true },
      });
      if (!shipment) {
        return NextResponse.json({ error: "Không tìm thấy hồ sơ CONT" }, { status: 404 });
      }
    }

    const result = await createPresignedPhotoUpload(parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    console.error("[POST /api/media/presign]", err);
    return NextResponse.json(
      { error: "Không thể tạo liên kết tải ảnh. Vui lòng thử lại." },
      { status: 400 }
    );
  }
}
