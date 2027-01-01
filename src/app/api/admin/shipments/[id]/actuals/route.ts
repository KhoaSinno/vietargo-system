import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logSecurityEvent } from "@/lib/audit";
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
            slotIndex: z.number().int().min(1).max(199),
            loadItemId: z.string().trim().max(120).nullable().optional(),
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
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "STAFF"]);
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

    let totalPhotosSaved = 0;
    let totalActualQty = 0;

    await prisma.$transaction(async (tx) => {
      for (const c of parsed.data.containers) {
        await tx.shipmentContainer.update({
          where: { id: c.id, shipmentId },
          data: {
            containerNumber: c.containerNumber || null,
            sealNumber: c.sealNumber || null,
            loadingDate: c.loadingDate ? new Date(c.loadingDate) : null,
            supervisorName: auth.session.fullName,
          },
        });

        await tx.containerLoadItem.deleteMany({ where: { containerId: c.id } });
        if (c.loadItems.length > 0) {
          totalActualQty += c.loadItems.reduce((s, li) => s + li.actualQty, 0);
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

        // Replace photos cleanly inside transaction so reordering (1 <-> 2) or deletions
        // NEVER trigger a unique (containerId, slotIndex) constraint conflict!
        if (c.photos) {
          totalPhotosSaved += c.photos.length;
          await tx.containerPhoto.deleteMany({ where: { containerId: c.id } });
          if (c.photos.length > 0) {
            await tx.containerPhoto.createMany({
              data: c.photos.map((ph) => ({
                containerId: c.id,
                slotIndex: ph.slotIndex,
                loadItemId: ph.loadItemId || null,
                caption: ph.caption || null,
                storageKey: ph.storageKey,
              })),
            });
          }
        }
      }
    });

    await logSecurityEvent({
      action: "ACTUALS_UPDATED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      targetType: "Shipment",
      targetId: shipmentId,
      request,
      metadata: {
        containerCount: parsed.data.containers.length,
        totalActualQty,
        totalPhotosSaved,
      },
    });

    revalidatePath(`/admin/shipments/${shipmentId}`);
    revalidatePath(`/admin/shipments/${shipmentId}/print-loading`);
    revalidatePath(`/admin/shipments/${shipmentId}/print-loading-en`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[PUT /api/admin/shipments/:id/actuals]", err);
    return NextResponse.json({ error: "Không thể lưu dữ liệu đóng hàng thực tế" }, { status: 500 });
  }
}
