import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { logSecurityEvent } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const rowEntrySchema = z.object({
  skuLabel: z.string().trim().min(1).max(160),
  colorHex: z.string().trim().min(4).max(20),
  qty: z.coerce.number().int().min(0),
  unitNetWeightKg: z.coerce.number().min(0),
  placement: z.enum(["BASE", "TOP_FILL", "LEFT", "RIGHT"]).default("BASE"),
});

const loadingRowSchema = z.object({
  rowIndex: z.coerce.number().int().min(1).max(100),
  positionNote: z.string().trim().max(120).optional().nullable(),
  entries: z.array(rowEntrySchema),
});

const saveLoadingLogSchema = z.object({
  containerNumber: z.string().trim().max(40).optional().nullable(),
  sealNumber: z.string().trim().max(40).optional().nullable(),
  loadingDate: z.string().optional().nullable(),
  truckPlate: z.string().trim().max(40).optional().nullable(),
  driverName: z.string().trim().max(120).optional().nullable(),
  driverPhone: z.string().trim().max(40).optional().nullable(),
  rows: z.array(loadingRowSchema),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string; containerId: string }> }
) {
  // STAFF, ACCOUNTANT, ADMIN, SUPER_ADMIN can record actual loading rows
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  const { id: shipmentId, containerId } = await context.params;
  const raw = await request.json().catch(() => null);
  const parsed = saveLoadingLogSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu nhật ký đóng hàng không hợp lệ." },
      { status: 400 }
    );
  }

  const container = await prisma.shipmentContainer.findFirst({
    where: { id: containerId, shipmentId },
    include: { loadingRows: true, loadItems: true },
  });
  if (!container) {
    return NextResponse.json({ error: "Không tìm thấy container thuộc hồ sơ này." }, { status: 404 });
  }

  const d = parsed.data;
  const isAdmin = auth.session.role === "SUPER_ADMIN" || auth.session.role === "ADMIN";

  // STAFF cannot delete previously saved rows (anti-tampering rule from ss.md)
  if (!isAdmin && container.loadingRows.length > 0) {
    const incomingSet = new Set(d.rows.map((r) => r.rowIndex));
    const missingExisting = container.loadingRows.find((r) => !incomingSet.has(r.rowIndex));
    if (missingExisting) {
      return NextResponse.json(
        {
          error: `Nhân viên không được xóa Hàng #${missingExisting.rowIndex} đã lưu. Bạn chỉ có thể sửa số lượng hoặc nhờ Admin xóa.`,
        },
        { status: 403 }
      );
    }
  }

  // Aggregate actual totals per SKU from all rows so ContainerLoadItem stays 100% in sync!
  const skuAgg = new Map<string, { qty: number; unitKg: number }>();
  for (const row of d.rows) {
    for (const entry of row.entries) {
      if (entry.qty <= 0) continue;
      const prev = skuAgg.get(entry.skuLabel) || { qty: 0, unitKg: entry.unitNetWeightKg };
      skuAgg.set(entry.skuLabel, {
        qty: prev.qty + entry.qty,
        unitKg: entry.unitNetWeightKg || prev.unitKg,
      });
    }
  }

  const saved = await prisma.$transaction(async (tx) => {
    await tx.shipmentContainer.update({
      where: { id: containerId },
      data: {
        ...(d.containerNumber !== undefined ? { containerNumber: d.containerNumber || null } : {}),
        ...(d.sealNumber !== undefined ? { sealNumber: d.sealNumber || null } : {}),
        ...(d.loadingDate !== undefined
          ? { loadingDate: d.loadingDate ? new Date(d.loadingDate) : null }
          : {}),
        truckPlate: d.truckPlate || null,
        driverName: d.driverName || null,
        driverPhone: d.driverPhone || null,
        // Always auto-attribute to authenticated user (never manual free-text input)
        supervisorName: auth.session.fullName,
        ...(container.loadingStartedAt ? {} : { loadingStartedAt: new Date() }),
      },
    });

    // Replace rows atomically
    await tx.containerLoadingRow.deleteMany({ where: { containerId } });
    if (d.rows.length > 0) {
      await tx.containerLoadingRow.createMany({
        data: d.rows.map((r) => ({
          containerId,
          rowIndex: r.rowIndex,
          positionNote: r.positionNote || null,
          skuBreakdownJson: r.entries as unknown as Prisma.InputJsonValue,
          savedByUserId: auth.session.userId,
          savedAt: new Date(),
        })),
      });
    }

    // Sync ContainerLoadItem actualQty & totalNetWeightKg when rows contain quantities
    if (skuAgg.size > 0) {
      const existingByLabel = new Map(container.loadItems.map((li) => [li.skuLabel, li]));
      for (const [skuLabel, agg] of skuAgg.entries()) {
        const match = existingByLabel.get(skuLabel);
        const totalNet = Math.round(agg.qty * agg.unitKg * 1000) / 1000;
        if (match) {
          await tx.containerLoadItem.update({
            where: { id: match.id },
            data: {
              actualQty: agg.qty,
              unitNetWeightKg: agg.unitKg,
              totalNetWeightKg: totalNet,
            },
          });
        } else {
          await tx.containerLoadItem.create({
            data: {
              containerId,
              skuLabel,
              plannedQty: 0,
              actualQty: agg.qty,
              unitNetWeightKg: agg.unitKg,
              totalNetWeightKg: totalNet,
            },
          });
        }
      }
    }

    return tx.shipmentContainer.findUnique({
      where: { id: containerId },
      include: {
        loadingRows: { orderBy: { rowIndex: "asc" } },
        loadItems: true,
      },
    });
  });

  await logSecurityEvent({
    action: "LOADING_LOG_SAVED",
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    targetType: "Shipment",
    targetId: shipmentId,
    request,
    metadata: {
      containerSeqNo: container.seqNo,
      rowCount: d.rows.length,
      totalActualQty: Array.from(skuAgg.values()).reduce((s, v) => s + v.qty, 0),
      truckPlate: d.truckPlate || null,
    },
  });

  revalidatePath(`/admin/shipments/${shipmentId}`);
  revalidatePath(`/admin/shipments/${shipmentId}/print-loading`);
  revalidatePath(`/admin/shipments/${shipmentId}/print-loading-en`);
  return NextResponse.json({ container: saved });
}
