import { NextResponse } from "next/server";
import { fetchLiveCarrierTracking, isLiveCarrierApiConfigured } from "@/lib/carrier-tracking";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const rl = checkRateLimit(getClientIp(request), RATE_LIMITS.TRACKING);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();

  if (!q || q.length < 4 || q.length > 64) {
    return NextResponse.json(
      { error: "Vui lòng nhập Số Booking, Số B/L hoặc Số Container (tối thiểu 4 ký tự)." },
      { status: 400 }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Hệ thống đang bảo trì kết nối dữ liệu." }, { status: 503 });
  }

  const shipment = await prisma.shipment.findFirst({
    where: {
      OR: [
        { code: { equals: q, mode: "insensitive" } },
        { bookingNumber: { equals: q, mode: "insensitive" } },
        { billOfLading: { equals: q, mode: "insensitive" } },
        {
          containers: {
            some: {
              containerNumber: { equals: q, mode: "insensitive" },
            },
          },
        },
        { bookingNumber: { contains: q, mode: "insensitive" } },
        { billOfLading: { contains: q, mode: "insensitive" } },
      ],
    },
    include: {
      shippingLine: { select: { name: true, scacCode: true, trackingUrl: true } },
      containers: {
        orderBy: { seqNo: "asc" },
        select: { containerNumber: true, sealNumber: true, loadingDate: true },
      },
      trackingEvents: {
        orderBy: { eventTime: "desc" },
        select: {
          eventTime: true,
          location: true,
          statusCode: true,
          description: true,
        },
      },
    },
  });

  if (!shipment) {
    // Fallback to live carrier API (JSONCargo / Maersk DCSA) so tracking renders in-app
    const live = await fetchLiveCarrierTracking(q);
    if (live) {
      return NextResponse.json({ tracking: live });
    }
    return NextResponse.json(
      {
        error: "Không tìm thấy lô hàng khớp với mã tra cứu.",
        liveApiConfigured: isLiveCarrierApiConfigured(),
      },
      { status: 404 }
    );
  }

  const carrierUrlTemplate = shipment.shippingLine?.trackingUrl || null;
  const refForCarrier = shipment.bookingNumber || shipment.billOfLading || q;
  const carrierTrackingUrl = carrierUrlTemplate
    ? carrierUrlTemplate.replace("{ref}", encodeURIComponent(refForCarrier))
    : null;

  // Strictly sanitized DTO: NO buyerName, NO costs, NO suppliers
  return NextResponse.json({
    tracking: {
      trackingRef: q,
      shippingLineName: shipment.shippingLine?.name || null,
      scacCode: shipment.shippingLine?.scacCode || null,
      carrierTrackingUrl,
      bookingNumber: shipment.bookingNumber,
      billOfLading: shipment.billOfLading,
      polPort: shipment.polPort,
      podPort: shipment.podPort,
      etd: shipment.etd ? shipment.etd.toISOString().slice(0, 10) : null,
      eta: shipment.eta ? shipment.eta.toISOString().slice(0, 10) : null,
      stage: shipment.stage,
      containerSummary: `${shipment.containerCount} × ${shipment.containerType}`,
      containers: shipment.containers.map((c) => ({
        containerNumber: c.containerNumber,
        sealNumber: c.sealNumber,
      })),
      timeline: shipment.trackingEvents.map((e) => ({
        eventTime: e.eventTime.toISOString(),
        location: e.location,
        statusCode: e.statusCode,
        description: e.description,
      })),
    },
  });
}
