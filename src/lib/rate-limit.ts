import { NextResponse } from "next/server";

export interface RateLimitConfig {
  keyPrefix: string;
  windowMs: number;
  maxRequests: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  timestamps: number[];
}

const MAX_BUCKETS = 10_000;
const buckets = new Map<string, Bucket>();

export const RATE_LIMITS = {
  LOGIN_IP: { keyPrefix: "login:ip", windowMs: 15 * 60 * 1000, maxRequests: 10 },
  LOGIN_EMAIL: { keyPrefix: "login:email", windowMs: 15 * 60 * 1000, maxRequests: 5 },
  TRACKING: { keyPrefix: "tracking:ip", windowMs: 60 * 1000, maxRequests: 30 },
  SCHEDULES: { keyPrefix: "schedules:ip", windowMs: 60 * 1000, maxRequests: 60 },
  MEDIA_UPLOAD: { keyPrefix: "media:user", windowMs: 60 * 1000, maxRequests: 20 },
  ADMIN_API: { keyPrefix: "admin:user", windowMs: 60 * 1000, maxRequests: 120 },
} as const satisfies Record<string, RateLimitConfig>;

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkRateLimit(
  identifier: string,
  config: RateLimitConfig,
  now = Date.now()
): RateLimitResult {
  const windowStart = now - config.windowMs;
  const key = `${config.keyPrefix}:${identifier}`;

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets.entries()) {
      if (b.timestamps.length === 0 || b.timestamps[b.timestamps.length - 1] < windowStart) {
        buckets.delete(k);
      }
    }
  }

  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);

  if (bucket.timestamps.length >= config.maxRequests) {
    const oldest = bucket.timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + config.windowMs - now) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, config.maxRequests - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStore(): void {
  buckets.clear();
}

export function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút." },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
        "Cache-Control": "no-store",
      },
    }
  );
}
