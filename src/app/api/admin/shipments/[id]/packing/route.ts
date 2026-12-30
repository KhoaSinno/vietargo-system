import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const savePackingSchema = z.object({
  cargoMode: z.enum(["charcoal", "standard"]).optional(),
  containerType: z.string().min(2).max(16).optional(),
  containerCount: z.number().int().min(1).max(50).optional(),
  packingPlanJson: z.record(z.string(), z.unknown()),
  syncPlannedItems: z.boolean().optional().default(false),
  plannedContainers: z
    .array(
      z.object({
        seqNo: z.number().int().min(1),
        items: z.array(
          z.object({
            skuLabel: z.string().trim().min(1),
            plannedQty: z.number().int().nonnegative(),
            unitNetWeightKg: z.number().nonnegative(),
          })
        ),
      })
    )
    .optional(),
});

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
    const parsed = savePackingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu phương án 3D không hợp lệ" },
        { status: 400 }
      );
    }

    const d = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      const ship = await tx.shipment.update({
        where: { id },
        data: {
          charcoalNylonWrap:
            d.cargoMode !== undefined ? d.cargoMode === "charcoal" : undefined,
          containerType: d.containerType,
          containerCount: d.containerCount,
          packingPlanJson: d.packingPlanJson as object,
        },
        select: {
          id: true,
          code: true,
          containerType: true,
          containerCount: true,
          charcoalNylonWrap: true,
          updatedAt: true,
        },
      });

      if (d.syncPlannedItems && d.plannedContainers && d.plannedContainers.length > 0) {
        const existingConts = await tx.shipmentContainer.findMany({
          where: { shipmentId: id },
          include: { loadItems: true },
        });
        const bySeq = new Map(existingConts.map((c) => [c.seqNo, c]));

        for (const pc of d.plannedContainers) {
          let cont = bySeq.get(pc.seqNo);
          if (!cont) {
            cont = await tx.shipmentContainer.create({
              data: { shipmentId: id, seqNo: pc.seqNo },
              include: { loadItems: true },
            });
          }

          // Preserve existing actualQty if present; only update/insert plannedQty
          const existingByLabel = new Map(
            cont.loadItems.map((li) => [li.skuLabel.toLowerCase(), li])
          );
          for (const item of pc.items) {
            const match = existingByLabel.get(item.skuLabel.toLowerCase());
            if (match) {
              await tx.containerLoadItem.update({
                where: { id: match.id },
                data: {
                  plannedQty: item.plannedQty,
                  unitNetWeightKg: item.unitNetWeightKg,
                },
              });
            } else {
              await tx.containerLoadItem.create({
                data: {
                  containerId: cont.id,
                  skuLabel: item.skuLabel,
                  plannedQty: item.plannedQty,
                  actualQty: 0,
                  unitNetWeightKg: item.unitNetWeightKg,
                  totalNetWeightKg: 0,
                },
              });
            }
          }
        }
      }

      return ship;
    });

    revalidatePath("/admin");
    revalidatePath("/admin/shipments");
    revalidatePath(`/admin/shipments/${id}`);
    return NextResponse.json({ shipment: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/shipments/:id/packing]", err);
    return NextResponse.json({ error: "Không thể lưu phương án 3D vào hồ sơ CONT" }, { status: 500 });
  }
}
