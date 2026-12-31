import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const saveActualsSchema = z.object({
  containers: z.array(
    z.object({
      id: z.string().min(1),
      containerNumber: z.string().trim().max(40).nullable().optional(),
      sealNumber: z.string().trim().max(40).nullable().optional(),
      loadingDate: z.string().nullable().optional(),
      loadItems: z.array(
        z.object({
          skuLabel: z.string().trim().min(1),
          productVariantId: z.string().nullable().optional(),
          plannedQty: z.number().int().nonnegative(),
          actualQty: z.number().int().nonnegative(),
          unitNetWeightKg: z.number().nonnegative(),
        })
      ),
      photos: z
        .array(
          z.object({
            slotIndex: z.number().int().min(1).max(120),
            caption: z.string().trim().max(160).nullable().optional(),
            storageKey: z.string().trim().min(1),
          })
        )
        .optional(),
    })
  ),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  try {
    const { id: shipmentId } = await context.params;
    const body = await request.json();
    const parsed = saveActualsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu đóng hàng thực tế không hợp lệ" },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      for (const c of parsed.data.containers) {
        await tx.shipmentContainer.update({
          where: { id: c.id, shipmentId },
          data: {
            containerNumber: c.containerNumber || null,
            sealNumber: c.sealNumber || null,
            loadingDate: c.loadingDate ? new Date(c.loadingDate) : null,
          },
        });

        await tx.containerLoadItem.deleteMany({ where: { containerId: c.id } });
        if (c.loadItems.length > 0) {
          await tx.containerLoadItem.createMany({
            data: c.loadItems.map((li) => ({
              containerId: c.id,
              skuLabel: li.skuLabel,
              productVariantId: li.productVariantId || null,
              plannedQty: li.plannedQty,
              actualQty: li.actualQty,
              unitNetWeightKg: li.unitNetWeightKg,
              totalNetWeightKg: Number((li.actualQty * li.unitNetWeightKg).toFixed(3)),
            })),
          });
        }

        if (c.photos) {
          // Remove deleted cargo photos (slotIndex >= 101) that are no longer in the submitted list
          const keptCargoSlots = c.photos
            .filter((ph) => ph.slotIndex >= 101)
            .map((ph) => ph.slotIndex);
          await tx.containerPhoto.deleteMany({
            where: {
              containerId: c.id,
              slotIndex: { gte: 101, notIn: keptCargoSlots },
            },
          });

          for (const ph of c.photos) {
            await tx.containerPhoto.upsert({
              where: {
                containerId_slotIndex: {
                  containerId: c.id,
                  slotIndex: ph.slotIndex,
                },
              },
              update: {
                caption: ph.caption || null,
                storageKey: ph.storageKey,
              },
              create: {
                containerId: c.id,
                slotIndex: ph.slotIndex,
                caption: ph.caption || null,
                storageKey: ph.storageKey,
              },
            });
          }
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[PUT /api/admin/shipments/:id/actuals]", err);
    return NextResponse.json({ error: "Không thể lưu dữ liệu đóng hàng thực tế" }, { status: 500 });
  }
}
