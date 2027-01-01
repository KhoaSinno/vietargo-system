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

  const priorityMap: Record<string, number> = {
    MAEU: 1, // Maersk
    MSCU: 2, // MSC
    HLCU: 3, // Hapag-Lloyd
  };

  for (let i = 0; i < VIETNAM_SHIPPING_LINES.length; i += 1) {
    const line = VIETNAM_SHIPPING_LINES[i];
    const displayOrder = (line.scacCode && priorityMap[line.scacCode]) || 10 + i;
    await prisma.shippingLine.upsert({
      where: { name: line.name },
      update: {
        scacCode: line.scacCode,
        trackingUrl: line.trackingUrl,
        displayOrder,
      },
      create: {
        ...line,
        displayOrder,
      },
    });
  }

  const total = await prisma.shippingLine.count();
  return NextResponse.json({ synced: VIETNAM_SHIPPING_LINES.length, total });
}
