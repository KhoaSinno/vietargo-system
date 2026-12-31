import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ledgerSchema = z.object({
  entryType: z.enum(["STOCK_IN", "SHIPMENT_OUT", "ADJUSTMENT"]),
  quantity: z.coerce.number().int(),
  unitCostVnd: z.coerce.number().min(0).optional().nullable(),
  note: z.string().trim().max(400).optional().nullable(),
  entryDate: z.string().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const raw = await request.json().catch(() => null);
  const parsed = ledgerSchema.safeParse(raw);
  if (!parsed.success || parsed.data.quantity === 0) {
    return NextResponse.json(
      { error: "Số lượng nhập/xuất/điều chỉnh phải khác 0." },
      { status: 400 }
    );
  }

  const sku = await prisma.packagingSku.findUnique({ where: { id } });
  if (!sku) {
    return NextResponse.json({ error: "Không tìm thấy mã bao bì." }, { status: 404 });
  }

  const d = parsed.data;
  const quantityDelta =
    d.entryType === "STOCK_IN"
      ? Math.abs(d.quantity)
      : d.entryType === "SHIPMENT_OUT"
        ? -Math.abs(d.quantity)
        : d.quantity;

  const entry = await prisma.packagingLedgerEntry.create({
    data: {
      packagingSkuId: id,
      entryType: d.entryType,
      quantityDelta,
      unitCostVnd: d.unitCostVnd ?? null,
      note: d.note || null,
      entryDate: d.entryDate ? new Date(d.entryDate) : new Date(),
      createdById: auth.session.userId,
    },
  });

  await logSecurityEvent({
    action: "PACKAGING_LEDGER_UPDATED",
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    targetType: "PackagingSku",
    targetId: id,
    request,
    metadata: { skuCode: sku.skuCode, entryType: d.entryType, quantityDelta },
  });

  revalidatePath("/admin/packaging");
  return NextResponse.json({ entry }, { status: 201 });
}
