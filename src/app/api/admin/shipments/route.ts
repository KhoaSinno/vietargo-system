import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createDefaultLocalChargesTemplate } from "@/lib/costing";
import { getLatestUsdVndRate } from "@/lib/fx-service";
import { noStoreJson } from "@/lib/http-cache";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { generateNextShipmentCode } from "@/lib/shipment-code";

const createShipmentSchema = z.object({
  code: z.string().trim().min(3).max(40).optional(),
  buyerName: z.string().trim().min(2, "Tên khách hàng tối thiểu 2 ký tự").max(160),
  commodityType: z.enum(["CHARCOAL", "FRUIT", "GENERAL"]).default("CHARCOAL"),
  charcoalNylonWrap: z.boolean().default(true),
  containerCount: z.number().int().min(1).max(30).default(1),
  containerType: z.enum(["20DC", "40DC", "40HC", "45HC"]).default("40HC"),
  bookingNumber: z.string().trim().max(80).optional(),
  billOfLading: z.string().trim().max(80).optional(),
  shippingLineId: z.string().optional().nullable(),
  forwarderAgent: z.string().trim().max(120).optional(),
  polPort: z.string().trim().max(80).default("HCM"),
  podPort: z.string().trim().max(80).optional(),
  loadingLocationId: z.string().optional().nullable(),
  plannedExportDate: z.string().optional().nullable(),
  estimatedFxRate: z.number().positive().optional(),
  assignedStaffId: z.string().optional().nullable(),
});

export async function GET(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const rawLimit = Number(searchParams.get("limit") || 200);
  const rawOffset = Number(searchParams.get("offset") || 0);
  const take = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.trunc(rawLimit)), 500) : 200;
  const skip = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;

  const shipments = await prisma.shipment.findMany({
    orderBy: { createdAt: "desc" },
    take,
    skip,
    include: {
      shippingLine: { select: { id: true, name: true } },
      loadingLocation: { select: { id: true, name: true } },
      assignedStaff: { select: { id: true, fullName: true } },
      containers: {
        select: {
          id: true,
          seqNo: true,
          containerNumber: true,
          _count: { select: { photos: true } },
        },
        orderBy: { seqNo: "asc" },
      },
    },
  });

  return noStoreJson({ shipments });
}

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createShipmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu khởi tạo CONT không hợp lệ" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const fxRate = d.estimatedFxRate || (await getLatestUsdVndRate()).rateVndPerUsd;
    const year = new Date().getFullYear();
    let code = d.code && d.code.length > 0 ? d.code.toUpperCase() : "";
    if (!code) {
      const existingYearCodes = await prisma.shipment.findMany({
        where: { code: { startsWith: `VA-${year}-` } },
        select: { code: true },
      });
      code = generateNextShipmentCode(
        existingYearCodes.map((r) => r.code),
        year,
      );
    }

    let locName = "KHO - CÁT LÁI";
    if (d.loadingLocationId) {
      const loc = await prisma.loadingLocation.findUnique({
        where: { id: d.loadingLocationId },
      });
      if (loc) locName = `${loc.name} - CÁT LÁI`;
    }

    const defaultCharges = createDefaultLocalChargesTemplate(
      d.polPort || "HCM",
      d.podPort || "POD",
      locName
    );

    const created = await prisma.shipment.create({
      data: {
        code,
        buyerName: d.buyerName,
        stage: "PLANNING",
        commodityType: d.commodityType,
        charcoalNylonWrap: d.charcoalNylonWrap,
        containerCount: d.containerCount,
        containerType: d.containerType,
        bookingNumber: d.bookingNumber || null,
        billOfLading: d.billOfLading || null,
        shippingLineId: d.shippingLineId || null,
        forwarderAgent: d.forwarderAgent || null,
        polPort: d.polPort || "HCM",
        podPort: d.podPort || null,
        loadingLocationId: d.loadingLocationId || null,
        plannedExportDate: d.plannedExportDate ? new Date(d.plannedExportDate) : null,
        estimatedFxRate: fxRate,
        estimatedFxAt: new Date(),
        assignedStaffId: d.assignedStaffId || auth.session.userId,
        containers: {
          create: Array.from({ length: d.containerCount }, (_, idx) => ({
            seqNo: idx + 1,
          })),
        },
        localCharges: {
          create: defaultCharges.map((ch) => ({
            sortOrder: ch.sortOrder,
            chargeName: ch.chargeName,
            costGroup: ch.costGroup,
            chargeBasis: ch.chargeBasis,
            unitLabel: ch.unitLabel,
            quantity: ch.chargeBasis === "PER_CONTAINER" ? d.containerCount : ch.quantity,
            rateAmount: ch.rateAmount,
            currency: ch.currency,
            vatPct: ch.vatPct,
          })),
        },
      },
      include: {
        containers: true,
        localCharges: { orderBy: { sortOrder: "asc" } },
      },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/shipments");
    return noStoreJson({ shipment: created }, 201);
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Mã hồ sơ CONT này đã tồn tại. Vui lòng chọn mã khác." },
        { status: 409 },
      );
    }
    console.error("[POST /api/admin/shipments]", err);
    return NextResponse.json({ error: "Không thể khởi tạo hồ sơ CONT" }, { status: 500 });
  }
}
