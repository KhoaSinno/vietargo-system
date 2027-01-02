import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const createSkuSchema = z.object({
  skuCode: z.string().trim().max(60).optional().default(""),
  name: z.string().trim().min(2, "Tên bao bì tối thiểu 2 ký tự").max(200),
  packagingType: z.enum(["CARTON", "PP_BAG", "KRAFT_BAG", "LINER", "OTHER"]).default("CARTON"),
  supplierId: z.string().optional().nullable(),
  warehouseNote: z.string().trim().max(240).optional().nullable(),
  moqQty: z.coerce.number().int().min(0).default(0),
  lowStockAlert: z.coerce.number().int().min(0).default(500),
  defaultUnitPrice: z.coerce.number().min(0).default(0),
  currency: z.enum(["USD", "VND"]).default("VND"),
  initialStockInQty: z.coerce.number().int().min(0).default(0),
});

export async function GET() {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const skus = await prisma.packagingSku.findMany({
    orderBy: [{ createdAt: "desc" }],
    include: {
      ledgerEntries: {
        orderBy: { entryDate: "desc" },
        take: 30,
      },
    },
  });

  const aggregates = await prisma.packagingLedgerEntry.groupBy({
    by: ["packagingSkuId", "entryType"],
    _sum: { quantityDelta: true },
  });

  const statsMap = new Map<string, { stockIn: number; stockOut: number; balanceQty: number }>();
  for (const row of aggregates) {
    const prev = statsMap.get(row.packagingSkuId) || { stockIn: 0, stockOut: 0, balanceQty: 0 };
    const delta = row._sum.quantityDelta || 0;
    if (row.entryType === "STOCK_IN") prev.stockIn += delta;
    else if (row.entryType === "SHIPMENT_OUT") prev.stockOut += Math.abs(delta);
    prev.balanceQty += delta;
    statsMap.set(row.packagingSkuId, prev);
  }

  const enriched = skus.map((s) => {
    const st = statsMap.get(s.id) || { stockIn: 0, stockOut: 0, balanceQty: 0 };
    return {
      ...s,
      stockIn: st.stockIn,
      stockOut: st.stockOut,
      balanceQty: st.balanceQty,
      isLowStock: st.balanceQty <= s.lowStockAlert,
    };
  });

  return NextResponse.json({ skus: enriched });
}

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const raw = await request.json().catch(() => null);
  const parsed = createSkuSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu bao bì không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  let finalCode = d.skuCode.trim().toUpperCase();
  if (!finalCode) {
    const existingCodes = await prisma.packagingSku.findMany({
      where: { skuCode: { startsWith: "BB-" } },
      select: { skuCode: true },
    });
    let maxNum = 0;
    for (const row of existingCodes) {
      const m = /^BB-(\d+)$/.exec(row.skuCode);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    finalCode = `BB-${String(maxNum + 1).padStart(3, "0")}`;
  } else {
    const dup = await prisma.packagingSku.findUnique({ where: { skuCode: finalCode } });
    if (dup) {
      return NextResponse.json({ error: `Mã bao bì "${finalCode}" đã tồn tại.` }, { status: 409 });
    }
  }

  const created = await prisma.packagingSku.create({
    data: {
      skuCode: finalCode,
      name: d.name,
      packagingType: d.packagingType,
      supplierId: d.supplierId || null,
      warehouseNote: d.warehouseNote || null,
      moqQty: d.moqQty,
      lowStockAlert: d.lowStockAlert,
      defaultUnitPrice: d.defaultUnitPrice,
      currency: d.currency,
      ...(d.initialStockInQty > 0
        ? {
            ledgerEntries: {
              create: {
                entryType: "STOCK_IN",
                quantityDelta: d.initialStockInQty,
                unitCostVnd: d.currency === "VND" ? d.defaultUnitPrice : null,
                note: "Nhập tồn kho ban đầu",
                createdById: auth.session.userId,
              },
            },
          }
        : {}),
    },
  });

  revalidatePath("/admin/packaging");
  return NextResponse.json({ sku: created }, { status: 201 });
}
