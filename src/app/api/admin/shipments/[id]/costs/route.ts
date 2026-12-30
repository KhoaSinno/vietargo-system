import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const saveCostsSchema = z.object({
  hasPackagingCost: z.boolean(),
  actualFxRate: z.number().positive().nullable().optional(),
  sellingIncoterm: z.enum(["FOB", "CFR", "CIF"]).default("FOB"),
  sellingPriceUsd: z.number().nonnegative().nullable().optional(),
  factoryCosts: z.array(
    z.object({
      supplierId: z.string().nullable().optional(),
      productName: z.string().trim().min(1),
      category: z.string().trim().nullable().optional(),
      quantityKg: z.number().nonnegative(),
      unitPrice: z.number().nonnegative(),
      currency: z.enum(["USD", "VND"]),
      manualTax: z.number().nonnegative().default(0),
    })
  ),
  packagingCosts: z.array(
    z.object({
      packagingType: z.string().trim().min(1),
      quantity: z.number().int().nonnegative(),
      unitPrice: z.number().nonnegative(),
      currency: z.enum(["USD", "VND"]),
      manualTax: z.number().nonnegative().default(0),
    })
  ),
  localCharges: z.array(
    z.object({
      sortOrder: z.number().int().min(1),
      chargeName: z.string().trim().min(1),
      costGroup: z.enum(["LOCAL_FOB", "OCEAN_FREIGHT", "INSURANCE_CIF"]),
      chargeBasis: z.enum(["PER_SHIPMENT", "PER_CONTAINER", "PER_DAY", "MANUAL"]),
      unitLabel: z.string().trim().min(1),
      quantity: z.number().nonnegative(),
      rateAmount: z.number().nonnegative(),
      currency: z.enum(["USD", "VND"]),
      vatPct: z.number().min(0).max(100),
      notes: z.string().nullable().optional(),
    })
  ),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Strict RBAC: STAFF receives 403 Forbidden
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = saveCostsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu chi phí không hợp lệ" },
        { status: 400 }
      );
    }

    const d = parsed.data;

    // Atomic transaction: estimatedFxRate is NEVER overwritten!
    await prisma.$transaction(async (tx) => {
      await tx.shipment.update({
        where: { id },
        data: {
          hasPackagingCost: d.hasPackagingCost,
          sellingIncoterm: d.sellingIncoterm,
          sellingPriceUsd: d.sellingPriceUsd ?? null,
          ...(d.actualFxRate !== undefined
            ? {
                actualFxRate: d.actualFxRate,
                actualFxAt: d.actualFxRate ? new Date() : null,
              }
            : {}),
        },
      });

      await tx.shipmentCostItem.deleteMany({ where: { shipmentId: id } });
      if (d.factoryCosts.length > 0) {
        await tx.shipmentCostItem.createMany({
          data: d.factoryCosts.map((fc) => ({
            shipmentId: id,
            supplierId: fc.supplierId || null,
            productName: fc.productName,
            category: fc.category || null,
            quantityKg: fc.quantityKg,
            unitPrice: fc.unitPrice,
            currency: fc.currency,
            manualTax: fc.manualTax,
          })),
        });
      }

      await tx.shipmentPackagingItem.deleteMany({ where: { shipmentId: id } });
      if (d.packagingCosts.length > 0) {
        await tx.shipmentPackagingItem.createMany({
          data: d.packagingCosts.map((pk) => ({
            shipmentId: id,
            packagingType: pk.packagingType,
            quantity: pk.quantity,
            unitPrice: pk.unitPrice,
            currency: pk.currency,
            manualTax: pk.manualTax,
          })),
        });
      }

      await tx.shipmentLocalCharge.deleteMany({ where: { shipmentId: id } });
      if (d.localCharges.length > 0) {
        await tx.shipmentLocalCharge.createMany({
          data: d.localCharges.map((ch) => ({
            shipmentId: id,
            sortOrder: ch.sortOrder,
            chargeName: ch.chargeName,
            costGroup: ch.costGroup,
            chargeBasis: ch.chargeBasis,
            unitLabel: ch.unitLabel,
            quantity: ch.quantity,
            rateAmount: ch.rateAmount,
            currency: ch.currency,
            vatPct: ch.vatPct,
            notes: ch.notes || null,
          })),
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[PUT /api/admin/shipments/:id/costs]", err);
    return NextResponse.json({ error: "Không thể lưu bảng chi phí" }, { status: 500 });
  }
}
