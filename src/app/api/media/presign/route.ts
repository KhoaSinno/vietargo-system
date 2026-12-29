import { NextResponse } from "next/server";
import { presignPhotoSchema } from "@/contracts/schemas";
import { requireRole } from "@/lib/auth";
import { createPresignedPhotoUpload, isStorageConfigured } from "@/lib/storage";

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isStorageConfigured()) {
    return NextResponse.json(
      { error: "Chưa cấu hình Cloudflare R2 / S3 storage trong .env." },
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

    const result = await createPresignedPhotoUpload(parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Không thể tạo presigned URL";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
