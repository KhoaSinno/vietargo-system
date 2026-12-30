import { NextResponse } from "next/server";
import { logSecurityEvent } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { buildBossReportDTO } from "@/lib/report-builder";
import { generateBossExcelBuffer, sanitizeFilenameSegment } from "@/lib/report-excel";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  const { id } = await context.params;
  const shipment = await prisma.shipment.findUnique({
    where: { id },
    include: {
      shippingLine: true,
      loadingLocation: true,
      containers: {
        orderBy: { seqNo: "asc" },
        include: {
          loadItems: true,
          photos: { orderBy: { slotIndex: "asc" } },
        },
      },
      factoryCosts: true,
      packagingCosts: true,
      localCharges: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!shipment) {
    return NextResponse.json({ error: "Không tìm thấy hồ sơ CONT" }, { status: 404 });
  }

  const report = buildBossReportDTO(shipment);
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") || "json";

  await logSecurityEvent({
    action: "REPORT_BOSS_EXPORTED",
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    targetType: "Shipment",
    targetId: shipment.id,
    request,
    metadata: { format },
  });

  if (format === "xlsx") {
    const buf = await generateBossExcelBuffer(report);
    const safeCode = sanitizeFilenameSegment(shipment.code);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="VietArgo-Boss-Report-${safeCode}.xlsx"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({ report });
}
