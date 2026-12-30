import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { seedDemoShipments } from "@/lib/demo-shipments";

export async function POST() {
  try {
    const { errorResponse } = await requireRole(["SUPER_ADMIN", "ADMIN"]);
    if (errorResponse) return errorResponse;

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Chưa cấu hình cơ sở dữ liệu (DATABASE_URL)." },
        { status: 503 },
      );
    }

    const result = await seedDemoShipments(prisma);
    return NextResponse.json({
      ok: true,
      created: result.createdCodes.length,
      skipped: result.skippedCodes.length,
      createdCodes: result.createdCodes,
      skippedCodes: result.skippedCodes,
    });
  } catch (err) {
    console.error("[POST /api/admin/shipments/seed-demo]", err);
    return NextResponse.json(
      { error: "Không thể khởi tạo dữ liệu mẫu." },
      { status: 500 },
    );
  }
}
