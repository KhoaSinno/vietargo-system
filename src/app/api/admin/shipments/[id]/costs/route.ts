import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logSecurityEvent } from "@/lib/audit";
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
      taxMode: z.enum(["PERCENT", "FIXED_AMOUNT"]).default("PERCENT"),
      manualTax: z.number().nonnegative().default(0),
    })
  ),
  packagingCosts: z.array(
    z.object({
      packagingSkuId: z.string().nullable().optional(),
      packagingType: z.string().trim().min(1),
      quantity: z.number().int().nonnegative(),
      unitPrice: z.number().nonnegative(),
      currency: z.enum(["USD", "VND"]),
      taxMode: z.enum(["PERCENT", "FIXED_AMOUNT"]).default("PERCENT"),
      manualTax: z.number().nonnegative().default(0),
    })
  ),
  localCharges: z.array(
    z.object({
      sortOrder: z.number().int().min(1),
      chargeName: z.string().trim().min(1),
      costGroup: z.enum(["LOCAL_FOB", "OCEAN_FREIGHT", "INSURANCE_CIF", "OTHER"]),
      chargeBasis: z.enum(["PER_SHIPMENT", "PER_CONTAINER", "PER_DAY", "MANUAL"]),
      unitLabel: z.string().trim().min(1),
      quantity: z.number().nonnegative(),
      rateAmount: z.number().nonnegative(),
      currency: z.enum(["USD", "VND"]),
      taxMode: z.enum(["PERCENT", "FIXED_AMOUNT"]).default("PERCENT"),
      vatPct: z.number().min(0).max(100),
      fixedVatAmount: z.number().nonnegative().default(0),
      notes: z.string().nullable().optional(),
    })
  ),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Strict RBAC: SUPER_ADMIN, ADMIN, ACCOUNTANT can write costs; STAFF receives 403
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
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

    // Atomic transaction: estimatedFxRate is NEVER overwritten; packaging ledger synced idempotently
    await prisma.$transaction(async (tx) => {
      const ship = await tx.shipment.update({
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
        select: { code: true },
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
            taxMode: fc.taxMode,
            manualTax: fc.manualTax,
          })),
        });
      }

      await tx.shipmentPackagingItem.deleteMany({ where: { shipmentId: id } });
      if (d.packagingCosts.length > 0) {
        await tx.shipmentPackagingItem.createMany({
          data: d.packagingCosts.map((pk) => ({
            shipmentId: id,
            packagingSkuId: pk.packagingSkuId || null,
            packagingType: pk.packagingType,
            quantity: pk.quantity,
            unitPrice: pk.unitPrice,
            currency: pk.currency,
            taxMode: pk.taxMode,
            manualTax: pk.manualTax,
          })),
        });
      }

      // Idempotent Packaging Inventory Stock-Out reconciliation (never double-deducts on re-save!)
      await tx.packagingLedgerEntry.deleteMany({
        where: { shipmentId: id, entryType: "SHIPMENT_OUT" },
      });
      if (d.hasPackagingCost) {
        const linkedPkg = d.packagingCosts.filter(
          (pk) => pk.packagingSkuId && pk.quantity > 0
        );
        if (linkedPkg.length > 0) {
          await tx.packagingLedgerEntry.createMany({
            data: linkedPkg.map((pk) => ({
              packagingSkuId: pk.packagingSkuId!,
              entryType: "SHIPMENT_OUT",
              quantityDelta: -Math.abs(pk.quantity),
              shipmentId: id,
              shipmentCode: ship.code,
              unitCostVnd: pk.currency === "VND" ? pk.unitPrice : null,
              note: `Xuất bao bì cho CONT ${ship.code} (${pk.packagingType})`,
              createdById: auth.session.userId,
            })),
          });
        }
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
            taxMode: ch.taxMode,
            vatPct: ch.vatPct,
            fixedVatAmount: ch.fixedVatAmount,
            notes: ch.notes || null,
          })),
        });
      }
    });

    await logSecurityEvent({
      action: "COST_UPDATED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      targetType: "Shipment",
      targetId: id,
      request,
      metadata: {
        factoryRows: d.factoryCosts.length,
        localChargeRows: d.localCharges.length,
        sellingIncoterm: d.sellingIncoterm,
      },
    });

    revalidatePath(`/admin/shipments/${id}`);
    revalidatePath("/admin/packaging");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[PUT /api/admin/shipments/:id/costs]", err);
    return NextResponse.json({ error: "Không thể lưu bảng chi phí" }, { status: 500 });
  }
}
