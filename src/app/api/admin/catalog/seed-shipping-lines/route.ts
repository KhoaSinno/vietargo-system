import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { VIETNAM_SHIPPING_LINES } from "@/lib/shipping-lines-data";

export async function POST() {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  for (const line of VIETNAM_SHIPPING_LINES) {
    await prisma.shippingLine.upsert({
      where: { name: line.name },
      update: { scacCode: line.scacCode, trackingUrl: line.trackingUrl },
      create: line,
    });
  }

  const total = await prisma.shippingLine.count();
  return NextResponse.json({ synced: VIETNAM_SHIPPING_LINES.length, total });
}
