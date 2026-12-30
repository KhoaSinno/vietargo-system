import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { noStoreJson } from "@/lib/http-cache";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { resolveMediaUrl } from "@/lib/storage";

const patchHeaderSchema = z.object({
  buyerName: z.string().trim().min(2).max(160).optional(),
  stage: z.enum(["PLANNING", "LOADING", "EXPORTED", "IN_TRANSIT", "DELIVERED"]).optional(),
  charcoalNylonWrap: z.boolean().optional(),
  containerCount: z.number().int().min(1).max(30).optional(),
  containerType: z.enum(["20DC", "40DC", "40HC", "45HC"]).optional(),
  bookingNumber: z.string().trim().max(80).nullable().optional(),
  billOfLading: z.string().trim().max(80).nullable().optional(),
  shippingLineId: z.string().nullable().optional(),
  forwarderAgent: z.string().trim().max(120).nullable().optional(),
  polPort: z.string().trim().max(80).nullable().optional(),
  podPort: z.string().trim().max(80).nullable().optional(),
  loadingLocationId: z.string().nullable().optional(),
  plannedExportDate: z.string().nullable().optional(),
  actualExportDate: z.string().nullable().optional(),
  etd: z.string().nullable().optional(),
  eta: z.string().nullable().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  const { id } = await context.params;
  const canViewCosts = hasPermission(auth.session.role, "costing:read");

  const shipment = await prisma.shipment.findUnique({
    where: { id },
    include: {
      shippingLine: true,
      loadingLocation: true,
      assignedStaff: { select: { id: true, fullName: true, email: true } },
      containers: {
        orderBy: { seqNo: "asc" },
        include: {
          loadItems: true,
          photos: { orderBy: { slotIndex: "asc" } },
        },
      },
      factoryCosts: canViewCosts ? { include: { supplier: true } } : false,
      packagingCosts: canViewCosts,
      localCharges: canViewCosts ? { orderBy: { sortOrder: "asc" } } : false,
      trackingEvents: { orderBy: { eventTime: "desc" } },
    },
  });

  if (!shipment) {
    return NextResponse.json({ error: "Không tìm thấy hồ sơ CONT" }, { status: 404 });
  }

  // Resolve photo CDN URLs and strip sensitive pricing fields for STAFF
  const containers = shipment.containers.map((c) => ({
    ...c,
    photos: c.photos.map((p) => ({
      ...p,
      url: resolveMediaUrl(p.storageKey),
    })),
  }));

  if (!canViewCosts) {
    return noStoreJson({
      canViewCosts: false,
      shipment: {
        ...shipment,
        containers,
        sellingPriceUsd: null,
        factoryCosts: [],
        packagingCosts: [],
        localCharges: [],
      },
    });
  }

  return noStoreJson({
    canViewCosts: true,
    shipment: {
      ...shipment,
      containers,
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchHeaderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật không hợp lệ" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updated = await prisma.shipment.update({
      where: { id },
      data: {
        buyerName: d.buyerName,
        stage: d.stage,
        charcoalNylonWrap: d.charcoalNylonWrap,
        containerCount: d.containerCount,
        containerType: d.containerType,
        bookingNumber: d.bookingNumber,
        billOfLading: d.billOfLading,
        shippingLineId: d.shippingLineId,
        forwarderAgent: d.forwarderAgent,
        polPort: d.polPort,
        podPort: d.podPort,
        loadingLocationId: d.loadingLocationId,
        plannedExportDate:
          d.plannedExportDate !== undefined
            ? d.plannedExportDate
              ? new Date(d.plannedExportDate)
              : null
            : undefined,
        actualExportDate:
          d.actualExportDate !== undefined
            ? d.actualExportDate
              ? new Date(d.actualExportDate)
              : null
            : undefined,
        etd: d.etd !== undefined ? (d.etd ? new Date(d.etd) : null) : undefined,
        eta: d.eta !== undefined ? (d.eta ? new Date(d.eta) : null) : undefined,
      },
    });

    // If containerCount increased, auto-add missing ShipmentContainer slots
    if (d.containerCount) {
      const existingConts = await prisma.shipmentContainer.findMany({
        where: { shipmentId: id },
        select: { seqNo: true },
      });
      const existingSet = new Set(existingConts.map((c) => c.seqNo));
      for (let seq = 1; seq <= d.containerCount; seq++) {
        if (!existingSet.has(seq)) {
          await prisma.shipmentContainer.create({
            data: { shipmentId: id, seqNo: seq },
          });
        }
      }
    }

    revalidatePath("/admin");
    revalidatePath("/admin/shipments");
    revalidatePath(`/admin/shipments/${id}`);
    return noStoreJson({ shipment: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/shipments/:id]", err);
    return NextResponse.json({ error: "Không thể cập nhật hồ sơ CONT" }, { status: 500 });
  }
}
