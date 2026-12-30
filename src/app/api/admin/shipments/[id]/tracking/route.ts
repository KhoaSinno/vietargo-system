import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

const addEventSchema = z.object({
  eventTime: z.string().min(1),
  location: z.string().trim().min(2).max(160),
  statusCode: z.enum([
    "LOADED",
    "DEPARTED",
    "TRANSSHIPMENT",
    "ARRIVED",
    "CUSTOMS_CLEARED",
    "DELIVERED",
  ]),
  description: z.string().trim().min(2).max(300),
});

export async function POST(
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
    const parsed = addEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu mốc hành trình không hợp lệ" },
        { status: 400 }
      );
    }

    const event = await prisma.trackingEvent.create({
      data: {
        shipmentId,
        eventTime: new Date(parsed.data.eventTime),
        location: parsed.data.location,
        statusCode: parsed.data.statusCode,
        description: parsed.data.description,
        source: "MANUAL",
      },
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/admin/shipments/:id/tracking]", err);
    return NextResponse.json({ error: "Không thể thêm mốc hành trình" }, { status: 500 });
  }
}
