import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const rl = checkRateLimit(getClientIp(request), RATE_LIMITS.SCHEDULES);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ schedules: [], shippingLines: [] });
  }

  const { searchParams } = new URL(request.url);
  const pol = (searchParams.get("pol") || "").trim();
  const pod = (searchParams.get("pod") || "").trim();
  const lineId = (searchParams.get("lineId") || "").trim();

  const [schedules, shippingLines] = await Promise.all([
    prisma.vesselSchedule.findMany({
      where: {
        ...(pol ? { polPort: { contains: pol, mode: "insensitive" } } : {}),
        ...(pod ? { podPort: { contains: pod, mode: "insensitive" } } : {}),
        ...(lineId ? { shippingLineId: lineId } : {}),
      },
      include: {
        shippingLine: { select: { id: true, name: true, scacCode: true } },
      },
      orderBy: { etd: "asc" },
      take: 100,
    }),
    prisma.shippingLine.findMany({
      select: { id: true, name: true, scacCode: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return NextResponse.json({
    shippingLines,
    schedules: schedules.map((s) => ({
      id: s.id,
      shippingLineId: s.shippingLineId,
      shippingLineName: s.shippingLine.name,
      scacCode: s.shippingLine.scacCode,
      polPort: s.polPort,
      podPort: s.podPort,
      vesselName: s.vesselName,
      voyageNo: s.voyageNo,
      etd: s.etd.toISOString().slice(0, 10),
      eta: s.eta.toISOString().slice(0, 10),
      transitDays: s.transitDays,
      isDirect: s.isDirect,
      transshipPort: s.transshipPort,
      cutoffDate: s.cutoffDate ? s.cutoffDate.toISOString().slice(0, 10) : null,
    })),
  });
}
