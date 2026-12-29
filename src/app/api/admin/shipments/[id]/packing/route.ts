import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const savePackingSchema = z.object({
  cargoMode: z.enum(["charcoal", "standard"]).optional(),
  containerType: z.string().min(2).max(16).optional(),
  containerCount: z.number().int().min(1).max(50).optional(),
  packingPlanJson: z.record(z.string(), z.unknown()),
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

    const updated = await prisma.shipment.update({
      where: { id },
      data: {
        charcoalNylonWrap:
          parsed.data.cargoMode !== undefined
            ? parsed.data.cargoMode === "charcoal"
            : undefined,
        containerType: parsed.data.containerType,
        containerCount: parsed.data.containerCount,
        packingPlanJson: parsed.data.packingPlanJson as object,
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

    return NextResponse.json({ shipment: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/shipments/:id/packing]", err);
    return NextResponse.json({ error: "Không thể lưu phương án 3D vào hồ sơ CONT" }, { status: 500 });
  }
}
