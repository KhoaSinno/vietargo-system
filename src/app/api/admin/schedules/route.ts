import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const createScheduleSchema = z.object({
  shippingLineId: z.string().min(1),
  polPort: z.string().trim().min(2).max(120),
  podPort: z.string().trim().min(2).max(120),
  vesselName: z.string().trim().min(2).max(120),
  voyageNo: z.string().trim().max(40).optional(),
  etd: z.string().min(8),
  eta: z.string().min(8),
  isDirect: z.boolean().default(true),
  transshipPort: z.string().trim().max(120).optional(),
  cutoffDate: z.string().optional(),
});

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu lịch tàu không hợp lệ" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const etdDate = new Date(d.etd);
    const etaDate = new Date(d.eta);
    const transitDays = Math.max(
      1,
      Math.round((etaDate.getTime() - etdDate.getTime()) / (1000 * 60 * 60 * 24))
    );

    const created = await prisma.vesselSchedule.create({
      data: {
        shippingLineId: d.shippingLineId,
        polPort: d.polPort,
        podPort: d.podPort,
        vesselName: d.vesselName,
        voyageNo: d.voyageNo || null,
        etd: etdDate,
        eta: etaDate,
        transitDays,
        isDirect: d.isDirect,
        transshipPort: d.isDirect ? null : d.transshipPort || null,
        cutoffDate: d.cutoffDate ? new Date(d.cutoffDate) : null,
        source: "MANUAL",
      },
    });

    return NextResponse.json({ schedule: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/admin/schedules]", err);
    return NextResponse.json({ error: "Không thể thêm lịch tàu" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Thiếu id lịch tàu" }, { status: 400 });
  }

  await prisma.vesselSchedule.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
