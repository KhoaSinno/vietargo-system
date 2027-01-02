import type { Prisma } from "@prisma/client";
import { isDatabaseConfigured, prisma } from "./prisma";

/**
 * Live Multi-Carrier Container / B/L / Booking Tracking Adapter
 * With PostgreSQL TrackingCache (2-hour TTL) to protect paid JSONCargo quota.
 *
 * Fetches live vessel & container milestones server-side so results render
 * directly inside app.vietargo.com/tracking without redirecting users away.
 *
 * Supported official API providers (configure in Dokploy Environment):
 * 1. JSONCargo API (`JSONCARGO_API_KEY`) — covers Maersk, MSC, CMA CGM, COSCO,
 *    ONE, Evergreen, Hapag-Lloyd, OOCL, HMM, Yang Ming, ZIM, etc. with 1 key.
 * 2. Maersk Official DCSA Track & Trace API (`MAERSK_CONSUMER_KEY`) — free tier
 *    from https://developer.maersk.com/ for Maersk B/L, Booking & Container numbers.
 */

export interface LiveTrackingResult {
  source: "TIMETOCARGO" | "JSONCARGO" | "MAERSK_DCSA";
  trackingRef: string;
  shippingLineName: string | null;
  scacCode: string | null;
  carrierTrackingUrl: string | null;
  bookingNumber: string | null;
  billOfLading: string | null;
  polPort: string | null;
  podPort: string | null;
  etd: string | null;
  eta: string | null;
  stage: string;
  containerSummary: string;
  containers: { containerNumber: string | null; sealNumber: string | null }[];
  timeline: {
    eventTime: string;
    location: string;
    statusCode: string;
    description: string;
  }[];
}

export function isLiveCarrierApiConfigured(): boolean {
  return Boolean(
    process.env.TIMETOCARGO_API_KEY ||
      process.env.JSONCARGO_API_KEY ||
      process.env.MAERSK_CONSUMER_KEY,
  );
}

async function fetchFromTimeToCargo(
  ref: string,
  apiKey: string,
): Promise<LiveTrackingResult | null> {
  const url = `https://tracking.timetocargo.com/v2/tracking?company=AUTO&value=${encodeURIComponent(ref)}`;
  const res = await fetch(url, {
    headers: {
      "X-API-Key": apiKey,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) return null;

  const json = (await res.json().catch(() => null)) as {
    status?: string;
    data?: {
      summary?: {
        company?: { full_name?: string; scac?: string; url?: string };
        origin?: { location?: string; date?: string };
        destination?: { location?: string; date?: string };
        status?: string;
      };
      locations?: Array<{ id?: number; name?: string; country?: string }>;
      containers?: Array<{
        number?: string;
        type?: string;
        events?: Array<{
          date?: string;
          status?: string;
          status_code?: string;
          location?: number | string;
          vessel?: string;
        }>;
      }>;
    };
  } | null;

  if (!json || (json.status && json.status !== "OK") || !json.data) {
    return null;
  }

  const d = json.data;
  const locMap = new Map<number, string>();
  for (const loc of d.locations || []) {
    if (typeof loc.id === "number") {
      locMap.set(
        loc.id,
        [loc.name, loc.country].filter(Boolean).join(", ") || "—",
      );
    }
  }

  const containers = (d.containers || []).map((c) => ({
    containerNumber: c.number || null,
    sealNumber: null,
  }));

  const rawEvents = (d.containers || []).flatMap((c) => c.events || []);
  const timeline = rawEvents
    .map((ev) => {
      const locName =
        typeof ev.location === "number"
          ? locMap.get(ev.location) || "—"
          : ev.location || "—";
      return {
        eventTime: ev.date || new Date().toISOString(),
        location: locName,
        statusCode: ev.status_code || "EVENT",
        description: [ev.status, ev.vessel ? `(${ev.vessel})` : ""]
          .filter(Boolean)
          .join(" ") || "Cập nhật hành trình",
      };
    })
    .sort(
      (a, b) =>
        new Date(b.eventTime).getTime() - new Date(a.eventTime).getTime(),
    );

  const firstType = d.containers?.[0]?.type;
  return {
    source: "TIMETOCARGO",
    trackingRef: ref,
    shippingLineName: d.summary?.company?.full_name || null,
    scacCode: d.summary?.company?.scac || null,
    carrierTrackingUrl: d.summary?.company?.url || null,
    bookingNumber: /^[A-Z]{4}\d{7}$/i.test(ref) ? null : ref,
    billOfLading: /^[A-Z]{4}\d{7}$/i.test(ref) ? null : ref,
    polPort: d.summary?.origin?.location || null,
    podPort: d.summary?.destination?.location || null,
    etd: d.summary?.origin?.date?.slice(0, 10) || null,
    eta: d.summary?.destination?.date?.slice(0, 10) || null,
    stage: d.summary?.status || "IN_TRANSIT",
    containerSummary:
      containers.length > 0
        ? `${containers.length} × ${firstType || "Container"}`
        : "TimeToCargo Live",
    containers,
    timeline,
  };
}

async function fetchFromMaerskDcsa(ref: string, consumerKey: string): Promise<LiveTrackingResult | null> {
  // Maersk DCSA Track & Trace v2 supports carrierBookingReference, transportDocumentReference, equipmentReference
  const paramName = /^[A-Z]{4}\d{7}$/i.test(ref)
    ? "equipmentReference"
    : "carrierBookingReference";
  const url = `https://api.maersk.com/track-and-trace-private/events?${paramName}=${encodeURIComponent(ref)}`;

  const res = await fetch(url, {
    headers: {
      "Consumer-Key": consumerKey,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    events?: Array<{
      eventDateTime?: string;
      eventType?: string;
      shipmentEventTypeCode?: string;
      transportEventTypeCode?: string;
      equipmentEventTypeCode?: string;
      description?: string;
      eventLocation?: { locationName?: string; UNLocationCode?: string };
      transportCall?: {
        location?: { locationName?: string; UNLocationCode?: string };
      };
      equipmentReference?: string;
    }>;
  };

  const events = Array.isArray(data?.events) ? data.events : [];
  if (events.length === 0) return null;

  const containersSet = new Set<string>();
  const timeline = events
    .map((ev) => {
      if (ev.equipmentReference) containersSet.add(ev.equipmentReference);
      const loc =
        ev.eventLocation?.locationName ||
        ev.transportCall?.location?.locationName ||
        ev.eventLocation?.UNLocationCode ||
        "—";
      const code =
        ev.transportEventTypeCode ||
        ev.equipmentEventTypeCode ||
        ev.shipmentEventTypeCode ||
        ev.eventType ||
        "EVENT";
      return {
        eventTime: ev.eventDateTime || new Date().toISOString(),
        location: loc,
        statusCode: code,
        description: ev.description || code,
      };
    })
    .sort((a, b) => new Date(b.eventTime).getTime() - new Date(a.eventTime).getTime());

  const firstLoc = timeline[timeline.length - 1]?.location || null;
  const lastLoc = timeline[0]?.location || null;

  return {
    source: "MAERSK_DCSA",
    trackingRef: ref,
    shippingLineName: "Maersk Line",
    scacCode: "MAEU",
    carrierTrackingUrl: `https://www.maersk.com/tracking/${encodeURIComponent(ref)}`,
    bookingNumber: ref,
    billOfLading: null,
    polPort: firstLoc,
    podPort: lastLoc,
    etd: timeline[timeline.length - 1]?.eventTime?.slice(0, 10) || null,
    eta: timeline[0]?.eventTime?.slice(0, 10) || null,
    stage: "IN_TRANSIT",
    containerSummary:
      containersSet.size > 0 ? `${containersSet.size} Container` : "Maersk Live",
    containers: Array.from(containersSet).map((c) => ({
      containerNumber: c,
      sealNumber: null,
    })),
    timeline,
  };
}

async function fetchFromJsonCargo(ref: string, apiKey: string): Promise<LiveTrackingResult | null> {
  const isContainer = /^[A-Z]{4}\d{7}$/i.test(ref);
  const endpoint = isContainer
    ? `https://api.jsoncargo.com/api/v1/containers/${encodeURIComponent(ref)}`
    : `https://api.jsoncargo.com/api/v1/containers/bol/${encodeURIComponent(ref)}`;

  const res = await fetch(endpoint, {
    headers: {
      "x-api-key": apiKey,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
  });

  if (!res.ok) return null;
  const json = (await res.json()) as {
    data?: {
      container_id?: string;
      bill_of_lading?: string;
      shipping_line_name?: string;
      container_type?: string;
      container_status?: string;
      loading_port?: string;
      discharging_port?: string;
      atd_origin?: string;
      eta_final_destination?: string;
      last_location?: string;
      last_movement_timestamp?: string;
      events?: Array<{
        timestamp?: string;
        location?: string;
        status?: string;
        description?: string;
      }>;
    };
  };

  const d = json?.data;
  if (!d) return null;

  const timeline = (d.events || []).map((ev) => ({
    eventTime: ev.timestamp || new Date().toISOString(),
    location: ev.location || "—",
    statusCode: ev.status || "UPDATE",
    description: ev.description || ev.status || "Cập nhật hành trình",
  }));

  if (timeline.length === 0 && d.last_location) {
    timeline.push({
      eventTime: d.last_movement_timestamp || new Date().toISOString(),
      location: d.last_location,
      statusCode: d.container_status || "IN_TRANSIT",
      description: d.container_status || "Đang vận chuyển",
    });
  }

  return {
    source: "JSONCARGO",
    trackingRef: ref,
    shippingLineName: d.shipping_line_name || null,
    scacCode: null,
    carrierTrackingUrl: null,
    bookingNumber: null,
    billOfLading: d.bill_of_lading || (!isContainer ? ref : null),
    polPort: d.loading_port || null,
    podPort: d.discharging_port || null,
    etd: d.atd_origin ? d.atd_origin.slice(0, 10) : null,
    eta: d.eta_final_destination ? d.eta_final_destination.slice(0, 10) : null,
    stage: d.container_status || "IN_TRANSIT",
    containerSummary: d.container_type || "Container",
    containers: d.container_id
      ? [{ containerNumber: d.container_id, sealNumber: null }]
      : [],
    timeline,
  };
}

export async function fetchLiveCarrierTracking(
  ref: string
): Promise<LiveTrackingResult | null> {
  const normalizedKey = `TRACK:${ref.trim().toUpperCase()}`;
  const ttlMinutes = Math.max(15, Number(process.env.TRACKING_CACHE_TTL_MIN || 120));

  // 1. Check PostgreSQL TrackingCache first (protects monthly JSONCargo quota)
  if (isDatabaseConfigured()) {
    try {
      const cached = await prisma.trackingCache.findUnique({
        where: { queryKey: normalizedKey },
      });
      if (cached && cached.expiresAt > new Date()) {
        return cached.payloadJson as unknown as LiveTrackingResult;
      }
    } catch {
      // Ignore cache read error
    }
  }

  const timeToCargoKey = process.env.TIMETOCARGO_API_KEY?.trim();
  const jsonCargoKey = process.env.JSONCARGO_API_KEY?.trim();
  const maerskKey = process.env.MAERSK_CONSUMER_KEY?.trim();
  let liveResult: LiveTrackingResult | null = null;

  if (timeToCargoKey) {
    try {
      liveResult = await fetchFromTimeToCargo(ref, timeToCargoKey);
    } catch {
      // Fallback to next configured provider
    }
  }

  if (!liveResult && jsonCargoKey) {
    try {
      liveResult = await fetchFromJsonCargo(ref, jsonCargoKey);
    } catch {
      // Fallback to Maersk if configured
    }
  }

  if (!liveResult && maerskKey) {
    try {
      liveResult = await fetchFromMaerskDcsa(ref, maerskKey);
    } catch {
      // Ignore upstream errors
    }
  }

  if (liveResult && isDatabaseConfigured()) {
    try {
      const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
      await prisma.trackingCache.upsert({
        where: { queryKey: normalizedKey },
        update: {
          provider: liveResult.source,
          payloadJson: liveResult as unknown as Prisma.InputJsonValue,
          fetchedAt: new Date(),
          expiresAt,
        },
        create: {
          queryKey: normalizedKey,
          provider: liveResult.source,
          payloadJson: liveResult as unknown as Prisma.InputJsonValue,
          expiresAt,
        },
      });
    } catch {
      // Ignore cache write error
    }
  }

  return liveResult;
}
