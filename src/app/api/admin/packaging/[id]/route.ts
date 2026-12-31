import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { executeOrRequestDeletion } from "@/lib/deletion-guard";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const updateSkuSchema = z.object({
  name: z.string().trim().min(2).max(200),
  packagingType: z.enum(["CARTON", "PP_BAG", "KRAFT_BAG", "LINER", "OTHER"]),
  warehouseNote: z.string().trim().max(240).optional().nullable(),
  moqQty: z.coerce.number().int().min(0),
  lowStockAlert: z.coerce.number().int().min(0),
  defaultUnitPrice: z.coerce.number().min(0),
  currency: z.enum(["USD", "VND"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const raw = await request.json().catch(() => null);
  const parsed = updateSkuSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu cập nhật bao bì không hợp lệ." }, { status: 400 });
  }

  const updated = await prisma.packagingSku.update({
    where: { id },
    data: {
      name: parsed.data.name,
      packagingType: parsed.data.packagingType,
      warehouseNote: parsed.data.warehouseNote || null,
      moqQty: parsed.data.moqQty,
      lowStockAlert: parsed.data.lowStockAlert,
      defaultUnitPrice: parsed.data.defaultUnitPrice,
      currency: parsed.data.currency,
    },
  });

  revalidatePath("/admin/packaging");
  return NextResponse.json({ sku: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.packagingSku.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy mã bao bì." }, { status: 404 });
  }

  return executeOrRequestDeletion({
    session: auth.session,
    request,
    targetType: "PACKAGING_SKU",
    targetId: id,
    targetLabel: `Mã bao bì ${existing.skuCode} (${existing.name})`,
    onDirectDelete: async () => {
      await prisma.packagingSku.delete({ where: { id } });
      revalidatePath("/admin/packaging");
      return NextResponse.json({ deleted: true });
    },
  });
}
