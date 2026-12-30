# Phase 7: Security Hardening, Defense-in-Depth & Audit Trail

> **Module Goal:** Harden `app.vietargo.com` against OWASP Top 10 threats, brute-force attacks, cross-subdomain CSRF (`*.vietargo.com`), stale JWT sessions, spoofed file uploads, and accidental data leaks — without introducing external infrastructure (no Redis required) or breaking existing workflows.  
> **Target Audience:** Fresher / Mid-level Next.js & Full-Stack Engineers.  
> **Prerequisites:** Phase 1–5 completed (Prisma `6.19.3`, Next.js 15 App Router, Dokploy + Traefik SSL). Compatible with Phase 6 (Performance & Reactivity).  
> **Security Baseline:** Audited against the `security-review` checklist and OWASP Top 10 on the live VietArgo codebase.

---

## 1. Security Audit Findings (Current Codebase Gap Analysis)

Before writing code, every item in Phase 7 maps to a **verified gap** found in the current repository:

| # | Severity | Current Gap (Verified in Repo) | Concrete Risk | Phase 7 Fix |
| :---: | :---: | --- | --- | --- |
| **S1** | **HIGH** | `next.config.ts` defines **zero** HTTP security headers (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`). | Clickjacking, MIME sniffing, XSS blast radius, protocol downgrade. | Strict security headers + CSP in `next.config.ts`. |
| **S2** | **HIGH** | State-changing `/api/*` routes rely solely on `SameSite=Lax` cookies with **no CSRF / Fetch Metadata / Origin check**. | Because `vietargo.com` (WordPress) and `app.vietargo.com` are `same-site`, a compromised plugin on WordPress can issue authenticated `POST/PATCH` requests to `app.vietargo.com` (`SameSite=Lax` does NOT block sibling subdomains). | `Sec-Fetch-Site: same-origin` + strict `Origin`/`Referer` guard in `src/middleware.ts` & `src/lib/csrf.ts`. |
| **S3** | **HIGH** | **Zero rate limiting** on `POST /api/auth/login`, `GET /api/tracking`, and `POST /api/media/presign`. | Brute-force / credential stuffing against Admin accounts, Booking/B/L enumeration, R2 presign spam. | Sliding-window rate limiter (`src/lib/rate-limit.ts`) with per-IP & per-user tiers + `429 Retry-After`. |
| **S4** | **HIGH** | **Stateless 7-day JWT cannot be revoked** (`src/lib/auth.ts` never checks `user.isActive` or password/role changes after login). | A deactivated employee or demoted `ADMIN` retains full CMS & cost-sheet access for up to 7 days. | Add `tokenVersion` to Prisma `User`, embed `tv` in JWT, validate `isActive` + `tv` in `requireRole()` (with short TTL cache). |
| **S5** | **HIGH** | `POST /api/media/presign` trusts client-supplied `contentType`, does not verify `shipmentId` exists in DB, and does not strip EXIF GPS metadata from warehouse photos sent to buyers. | Spoofed non-image uploads, orphaned R2 keys, GPS/device metadata leakage in buyer reports, error message leak (`err.message`). | Verify `shipmentId` in DB + add server-side validated image upload (`POST /api/media/upload`) with magic-byte check + `sharp` re-encode & EXIF stripping. |
| **S6** | **MEDIUM** | `POST /api/auth/login` has **email-enumeration timing leak** (skips `bcrypt.compare` when user not found) and plain `!==` comparison on bootstrap password; `/login?next=` lacks strict relative-path validation. | Account enumeration via response latency; open redirect phishing (`?next=//evil.com`). | Constant-time dummy bcrypt hash + `crypto.timingSafeEqual` + `sanitizeRedirectPath()`. |
| **S7** | **MEDIUM** | **No immutable Security Audit Log** and **no automated security gate** in `.github/workflows/ci-deploy.yml`. | No forensic trail for who viewed/edited costs, exported boss reports, or changed user roles; vulnerable npm dependencies could ship undetected. | Prisma `SecurityAuditLog` model + `logSecurityEvent()` + CI `pnpm audit` & security Vitest suite. |
| **S8** | **MEDIUM** | Excel exports (`report/boss`, `report/buyer`) interpolate `shipment.code` unsanitized into `Content-Disposition` and write raw user strings (`buyerName`, `skuName`, `note`) without Excel Formula Injection protection; `PATCH /api/admin/shipments/[id]` allows `STAFF` to modify commercial header fields (`buyerName`, `containerCount`). | HTTP header injection via crafted `shipment.code`; spreadsheet formula injection (`=HYPERLINK(...)`) when buyers/bosses open `.xlsx`; over-broad `STAFF` write scope on commercial headers. | Sanitize filename (`replace(/[^a-zA-Z0-9_-]/g, "")`), escape leading `=`, `+`, `-`, `@` in `report-excel.ts`, and restrict `buyerName` / `containerCount` edits on `PATCH /shipments/[id]` to `ADMIN`/`SUPER_ADMIN`. |

---

## 2. Module Architecture & Defense-in-Depth Request Flow

```mermaid
flowchart TD
    REQ["Incoming HTTP Request<br/>(Browser / Mobile / API)"] --> HDR["Layer 1: Security Headers<br/>(next.config.ts: CSP, HSTS, X-Frame-Options, nosniff)"]
    HDR --> MW["Layer 2: Edge Middleware (src/middleware.ts)<br/>1. CSRF Guard (Sec-Fetch-Site + Origin on POST/PATCH/PUT/DELETE)<br/>2. Auth Gate on /admin/* & /api/admin/* & /api/media/*<br/>3. Open-Redirect Sanitizer on ?next="]
    MW -->|Invalid Origin / Cross-Site| R403["403 Forbidden (CSRF)"]
    MW -->|Missing / Invalid JWT| R401["401 Unauthorized / Redirect /login"]
    MW --> RL["Layer 3: Rate Limiter (src/lib/rate-limit.ts)<br/>Login: 5/15m · Tracking: 30/1m · Presign: 20/1m · Admin: 120/1m"]
    RL -->|Quota Exceeded| R429["429 Too Many Requests + Retry-After"]
    RL --> AUTH["Layer 4: Live RBAC & Revocation (requireRole)<br/>Verify JWT + User.isActive + User.tokenVersion"]
    AUTH -->|Revoked / Inactive / Wrong Role| R403B["401 / 403 + Clear Cookie"]
    AUTH --> ZOD["Layer 5: Zod Strict Validation & Magic-Byte Upload<br/>Whitelist schemas · sharp re-encode · EXIF strip"]
    ZOD --> DB["Layer 6: Prisma 6 Parameterized Queries<br/>+ SecurityAuditLog (Immutable Trail)"]
```

### Session Revocation Sequence (`tokenVersion`)

```mermaid
sequenceDiagram
    participant SA as Super Admin
    participant API as PATCH /api/admin/users/:id
    participant DB as PostgreSQL (User)
    participant EMP as Former Staff Browser
    participant CMS as GET /api/admin/shipments

    SA->>API: Set isActive=false (or reset password / change role)
    API->>DB: UPDATE User SET isActive=false, tokenVersion = tokenVersion + 1
    API->>DB: INSERT SecurityAuditLog (USER_DEACTIVATED)
    API-->>SA: 200 OK

    EMP->>CMS: Request with old 7-day va_session JWT (tv: 0)
    CMS->>DB: Check user { isActive, role, tokenVersion }
    DB-->>CMS: { isActive: false, tokenVersion: 1 }
    CMS-->>EMP: 401 Unauthorized + Set-Cookie: va_session="" (Max-Age=0)
```

---

## 3. Exact Directory & File Map

| File Path | Action | Single Responsibility |
| --- | :---: | --- |
| `next.config.ts` | **Edit** | Add global security headers (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) and `poweredByHeader: false`. |
| `prisma/schema.prisma` | **Edit** | Add `tokenVersion Int @default(0)` to `User`; add `SecurityAuditLog` model with composite indexes. |
| `src/lib/csrf.ts` | **Create** | Pure helper `verifySameOrigin(request)` (Fetch Metadata `Sec-Fetch-Site` + strict `Origin`/`Referer` fallback) and `sanitizeRedirectPath(next)`. |
| `src/lib/rate-limit.ts` | **Create** | Zero-dependency sliding-window rate limiter with automatic stale-key eviction, IP extraction (`x-forwarded-for` / `x-real-ip`), and `429` response helper. |
| `src/lib/audit.ts` | **Create** | `logSecurityEvent()` helper to persist immutable audit records (`LOGIN_SUCCESS`, `LOGIN_FAILED`, `USER_UPDATED`, `COST_UPDATED`, `REPORT_EXPORTED`, `UPLOAD_REJECTED`) with PII/secret redaction. |
| `src/lib/auth.ts` | **Edit** | Embed `tv` (`tokenVersion`) in JWT; upgrade `requireRole()` to verify `isActive`, `role`, and `tokenVersion` against DB (with 15-second LRU/TTL cache + immediate invalidation on user mutation); add constant-time dummy bcrypt hash for timing-safe login. |
| `src/lib/upload-validator.ts` | **Create** | Server-side image validation: 10 MB hard cap, magic-byte inspection (JPEG/PNG/WebP), `sharp` full decode & re-encode (`limitInputPixels: 4096 * 4096`, `.rotate()`, strip EXIF GPS/device metadata). |
| `src/middleware.ts` | **Edit** | Expand matcher to cover `/admin/:path*`, `/api/admin/:path*`, `/api/media/:path*`, `/api/auth/:path*`; enforce CSRF guard on all mutating API methods and JWT presence on admin/media APIs. |
| `src/app/api/auth/login/route.ts` | **Edit** | Add IP + email rate limiting (5/15m), timing-safe bootstrap password comparison (`crypto.timingSafeEqual`), dummy bcrypt on unknown email, and `SecurityAuditLog` entries. |
| `src/app/api/admin/users/[id]/route.ts` | **Edit** | Increment `tokenVersion` + invalidate session cache whenever `isActive`, `role`, or `password` changes; write `SecurityAuditLog`. |
| `src/app/api/tracking/route.ts` | **Edit** | Add IP rate limiting (30/min) and safe error responses (no reflected raw query string in errors). |
| `src/app/api/media/presign/route.ts` | **Edit** | Verify `shipmentId` exists in DB, enforce per-user rate limit (20/min), sanitize 500/400 errors (never leak raw SDK/internal error messages). |
| `src/app/api/media/upload/route.ts` | **Create** | Hardened server-validated image upload endpoint (reads multipart/binary body -> `validateAndSanitizeImage()` -> puts re-encoded buffer to R2 with `Content-Type` from detected magic bytes). |
| `src/contracts/schemas.ts` | **Edit** | Strengthen password policy (min 10 chars, at least 1 letter + 1 digit) on `createUserSchema` & `updateUserSchema`. |
| `src/app/login/page.tsx` | **Edit** | Use `sanitizeRedirectPath()` before redirecting to `next` query param. |
| `src/lib/report-excel.ts` | **Edit** | Sanitize user-supplied text cells against Excel Formula Injection (prefix leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`). |
| `src/app/api/admin/shipments/[id]/route.ts` | **Edit** | Enforce field-level RBAC on `PATCH`: restrict commercial header fields (`buyerName`, `containerCount`, `containerType`) to `ADMIN`/`SUPER_ADMIN`. |
| `src/app/api/admin/shipments/[id]/report/*/route.ts` | **Edit** | Sanitize `shipment.code` in `Content-Disposition` header and write `REPORT_EXPORTED` to `SecurityAuditLog`. |
| `src/lib/security.test.ts` | **Create** | Automated Vitest security test suite (CSRF, open-redirect, rate-limit 429, magic-byte spoofing, `tokenVersion` revocation, password policy, Excel formula escaping). |
| `.github/workflows/ci-deploy.yml` | **Edit** | Add `pnpm audit --audit-level=high` step before build & deploy. |

---

## 4. Data Models, TypeScript Interfaces & Validation Contracts

### 4.1 Prisma 6 Schema Additions (`prisma/schema.prisma`)

Keep Prisma pinned to `6.19.3`. Add `tokenVersion` to `User` and create `SecurityAuditLog`:

```prisma
model User {
  id           String   @id @default(cuid())
  email        String   @unique
  fullName     String
  passwordHash String
  role         UserRole @default(STAFF)
  isActive     Boolean  @default(true)
  tokenVersion Int      @default(0) // Incremented on deactivation, role change, or password reset
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  // ... existing relations ...
  auditLogs    SecurityAuditLog[]
}

model SecurityAuditLog {
  id         String   @id @default(cuid())
  actorId    String?
  actorEmail String?
  actorRole  String?
  action     String   // e.g. LOGIN_SUCCESS, LOGIN_FAILED, USER_UPDATED, COST_UPDATED, REPORT_EXPORTED
  targetType String?  // e.g. User, Shipment, Media
  targetId   String?
  ipAddress  String?
  userAgent  String?
  metadata   Json?    // Strictly redacted: NEVER store passwords, tokens, or raw cookies
  createdAt  DateTime @default(now())

  actor User? @relation(fields: [actorId], references: [id], onDelete: SetNull)

  @@index([action, createdAt(sort: Desc)])
  @@index([actorId, createdAt(sort: Desc)])
  @@index([targetType, targetId])
}
```

### 4.2 TypeScript Contracts

```ts
// src/lib/auth.ts
export interface SessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: AppRole;
  tv: number; // tokenVersion
}

// src/lib/rate-limit.ts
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

// src/lib/upload-validator.ts
export interface SanitizedImageResult {
  buffer: Buffer;
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
  width: number;
  height: number;
}
```

### 4.3 Zod Validation Hardening (`src/contracts/schemas.ts`)

```ts
export const strongPasswordSchema = z
  .string()
  .min(10, "Mật khẩu tối thiểu 10 ký tự")
  .max(128, "Mật khẩu tối đa 128 ký tự")
  .regex(/[A-Za-z]/, "Mật khẩu phải có ít nhất 1 chữ cái")
  .regex(/[0-9]/, "Mật khẩu phải có ít nhất 1 chữ số");
```

---

## 5. Step-by-Step Implementation Flow

### Step 1: Global Security Headers & CSP (`next.config.ts`)

Disable `X-Powered-By` and configure strict headers. Note that Three.js WebGL + Next.js App Router + Google Fonts (`next/font/google` self-hosted at build time) work cleanly with:

```ts
import type { NextConfig } from "next";

const mediaCdnOrigin = (process.env.MEDIA_CDN_BASE_URL || "").replace(/\/+$/, "");

const cspDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  // Next.js hydration inline bootstrap scripts require 'unsafe-inline' unless nonce-based middleware is wired;
  // track removal in follow-up if nonce middleware is adopted. Never allow 'unsafe-eval'.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${mediaCdnOrigin}`.trim(),
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  `connect-src 'self' ${mediaCdnOrigin} https://*.r2.cloudflarestorage.com`.trim(),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
```

### Step 2: Cross-Subdomain CSRF Guard & Open-Redirect Sanitizer (`src/lib/csrf.ts`)

Because `vietargo.com` (WordPress) and `app.vietargo.com` share the same root site, **`SameSite=Lax` does NOT protect against CSRF from `vietargo.com`**. Enforce `Sec-Fetch-Site: same-origin` (rejecting `same-site` and `cross-site`), with a strict `Origin`/`Referer` fallback:

```ts
export function verifySameOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const expectedOrigin = new URL(request.url).origin;
  const fetchSite = request.headers.get("sec-fetch-site");

  if (fetchSite) {
    // Strictly accept only same-origin (rejects sibling subdomains arriving as 'same-site')
    if (fetchSite !== "same-origin" && fetchSite !== "none") {
      return false;
    }
  }

  const origin = request.headers.get("origin");
  if (origin) {
    return origin === expectedOrigin;
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  // Reject mutating browser/API requests that send neither Fetch Metadata nor Origin/Referer
  return false;
}

export function sanitizeRedirectPath(nextParam: string | null | undefined): string {
  if (!nextParam) return "/admin";
  const trimmed = nextParam.trim();
  // Must start with a single '/' and never '//' or '/\' or contain protocol schemes
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/admin";
  }
  return trimmed;
}
```

### Step 3: Zero-Dependency Sliding-Window Rate Limiter (`src/lib/rate-limit.ts`)

Fits VietArgo's single-container Dokploy deployment (no Redis required) with bounded memory (`MAX_BUCKETS = 10_000` + periodic cleanup):

```ts
import { NextResponse } from "next/server";

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

export function getClientIp(request: Request): string {
  // Traefik/Dokploy sets x-forwarded-for (leftmost is client IP behind trusted proxy)
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkRateLimit(
  identifier: string,
  config: { keyPrefix: string; windowMs: number; maxRequests: number }
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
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

export function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau." },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfterSeconds) },
    }
  );
}
```

**Recommended Rate-Limit Tiers:**

| Endpoint | Key | Limit | Window |
| --- | --- | :---: | :---: |
| `POST /api/auth/login` | IP **and** normalized email | 5 req | 15 min |
| `GET /api/tracking` | IP | 30 req | 1 min |
| `GET /api/schedules` | IP | 60 req | 1 min |
| `POST /api/media/presign` & `/upload` | `session.userId` | 20 req | 1 min |
| `/api/admin/*` | `session.userId` | 120 req | 1 min |

### Step 4: Instant JWT Revocation (`tokenVersion`) & Timing-Safe Login (`src/lib/auth.ts`, `login/route.ts`)

1. **In `src/lib/auth.ts`:**
   - Include `tv: payload.tv` in `signSessionToken` and parse `tv: Number(payload.tv ?? 0)` in `verifySessionToken`.
   - Maintain a small 15-second in-memory user-status cache (`Map<string, { isActive: boolean; role: AppRole; tokenVersion: number; expiresAt: number }>`) with an exported `invalidateUserSessionCache(userId: string)` helper.
   - Inside `requireRole()`, after verifying the JWT, check the cached/DB user record:
     - If `!dbUser || !dbUser.isActive || dbUser.tokenVersion !== session.tv || dbUser.role !== session.role`: return `401 Unauthorized` and call `clearSessionCookie(res)`.
2. **In `src/app/api/admin/users/[id]/route.ts`:**
   - Whenever `isActive`, `role`, or `password` is modified, include `tokenVersion: { increment: 1 }` in `prisma.user.update(...)` and call `invalidateUserSessionCache(id)`.
3. **In `src/app/api/auth/login/route.ts`:**
   - Check rate limit by IP and by email BEFORE querying DB.
   - Use `crypto.timingSafeEqual` (comparing equal-length SHA-256 digests) when checking `SEED_SUPER_ADMIN_PASSWORD` during first-boot bootstrap.
   - When `user` is not found, run `await verifyPassword(password, DUMMY_BCRYPT_HASH)` so response time matches a real user check (prevents email enumeration).
   - Log `LOGIN_SUCCESS` or `LOGIN_FAILED` via `logSecurityEvent()`.

### Step 5: Magic-Byte Image Validation & EXIF Stripping (`src/lib/upload-validator.ts` & `/api/media/upload`)

Install `sharp` (`pnpm add sharp`) if not already present (Next.js standalone on Alpine Linux already supports `sharp` cleanly). Validate uploads server-side instead of trusting client MIME headers:

```ts
import sharp from "sharp";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

function detectImageMagicBytes(buf: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function validateAndSanitizeImage(raw: Buffer) {
  if (raw.length === 0 || raw.length > MAX_BYTES) {
    throw new Error("File size must be between 1 byte and 10 MB.");
  }

  const detectedMime = detectImageMagicBytes(raw);
  if (!detectedMime) {
    throw new Error("Unsupported or spoofed image file.");
  }

  // Full decode + re-encode: rejects polyglot/corrupt files, prevents pixel floods,
  // applies EXIF orientation, and strips all EXIF GPS/camera metadata.
  const pipeline = sharp(raw, { limitInputPixels: 4096 * 4096 }).rotate();
  let output: Buffer;
  let ext: "jpg" | "png" | "webp";

  if (detectedMime === "image/png") {
    output = await pipeline.png({ compressionLevel: 8 }).toBuffer();
    ext = "png";
  } else if (detectedMime === "image/webp") {
    output = await pipeline.webp({ quality: 84 }).toBuffer();
    ext = "webp";
  } else {
    output = await pipeline.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    ext = "jpg";
  }

  const meta = await sharp(output).metadata();
  return {
    buffer: output,
    mime: detectedMime,
    ext,
    width: meta.width ?? 0,
    height: meta.height ?? 0,
  };
}
```

- In `POST /api/media/presign`: verify `await prisma.shipment.findUnique({ where: { id: shipmentId }, select: { id: true } })` exists before issuing any presigned URL, and return generic `400`/`500` error messages (never expose raw AWS SDK / R2 error strings).
- For 6-photo warehouse uploads sent in Buyer Reports, route through `POST /api/media/upload` so every photo is magic-byte verified and EXIF-stripped before being stored in R2.

### Step 6: Defense-in-Depth Middleware (`src/middleware.ts`)

Expand `src/middleware.ts` matcher to:
```ts
export const config = {
  matcher: [
    "/admin/:path*",
    "/api/admin/:path*",
    "/api/media/:path*",
    "/api/auth/:path*",
  ],
};
```
1. For any `/api/*` request with method `POST | PATCH | PUT | DELETE`: call `verifySameOrigin(request)` → return `403` JSON if invalid.
2. For `/api/admin/*` and `/api/media/*`: verify `va_session` JWT signature → return `401` JSON if missing/expired (defense-in-depth alongside route-level `requireRole()`).
3. For `/admin/*`: redirect unauthenticated requests to `/login?next=${encodeURIComponent(pathname)}`.

### Step 7: CI Security Gate (`.github/workflows/ci-deploy.yml`)

Add a dependency vulnerability check before building:
```yaml
- name: Security dependency audit
  run: pnpm audit --audit-level=high
```

---

## 6. Security Rules & Common Pitfalls

- **Never rely on `SameSite=Lax` alone** when `app.vietargo.com` is a subdomain of `vietargo.com` (WordPress). Always keep `verifySameOrigin()` rejecting `Sec-Fetch-Site: same-site` on mutating APIs.
- **Never log credentials, JWTs, or full request headers** in `console.error` or `SecurityAuditLog.metadata`. Log only `{ actorId, actorEmail, action, targetId, ipAddress }`.
- **Never expose raw `err.message` or Prisma error codes** in HTTP responses in production — log full details server-side and return generic Vietnamese messages to the client.
- **Never bypass `SUPER_ADMIN` protection:** Keep `SUPER_ADMIN` hidden from `GET /api/admin/users` and blocked (`403`) on `PATCH /api/admin/users/[id]`.
- **Never downgrade Prisma from `6.19.3`** or commit `.env` / secrets to Git. If a secret is ever leaked into Git history, **rotate it immediately** in Dokploy and Cloudflare R2.
- **Cloudflare R2 Bucket Hardening:** Configure R2 CORS to allow only `https://app.vietargo.com` (never `*` for `PUT`), and set response header `X-Content-Type-Options: nosniff` on the custom media CDN domain.

---

## 7. Local & Production Verification Checklist

### Automated Verification Commands

```powershell
# 1. Push Prisma 6 schema (tokenVersion + SecurityAuditLog)
.\node_modules\.bin\prisma db push

# 2. Typecheck
.\node_modules\.bin\tsc --noEmit

# 3. Run full Vitest suite including src/lib/security.test.ts
.\node_modules\.bin\vitest run

# 4. Dependency vulnerability audit
pnpm audit --audit-level=high

# 5. Production build
.\node_modules\.bin\next build
```

### Manual & Production Acceptance Criteria (`https://app.vietargo.com`)

| # | Test Case | Expected Result |
| :---: | --- | --- |
| 1 | `curl -I https://app.vietargo.com/xep-container` | Contains `content-security-policy`, `x-frame-options: DENY`, `x-content-type-options: nosniff`, `strict-transport-security`, and NO `x-powered-by` header. |
| 2 | `POST /api/admin/shipments` with `Origin: https://vietargo.com` (sibling subdomain) | `403 Forbidden` (CSRF blocked even with valid session cookie). |
| 3 | 6 rapid failed logins on `POST /api/auth/login` | 6th request returns `429 Too Many Requests` with `Retry-After` header. |
| 4 | Deactivate a logged-in `STAFF` user as `SUPER_ADMIN`, then immediately call `GET /api/admin/shipments` with the old `va_session` cookie | `401 Unauthorized` immediately (no 7-day wait) and cookie cleared. |
| 5 | Visit `/login?next=//evil.com` and sign in | Redirects safely to `/admin`, never to `evil.com`. |
| 6 | Upload a `.txt` file renamed to `.jpg` with `Content-Type: image/jpeg` to `/api/media/upload` | `400 Bad Request` (rejected by magic-byte check). |
| 7 | Upload a real smartphone JPEG with GPS EXIF to `/api/media/upload` | `200 OK`; downloaded image from R2 has **zero EXIF GPS tags**. |
| 8 | Check `SecurityAuditLog` table after login & user edit | Immutable rows recorded with `action`, `actorId`, `ipAddress`, and zero password/token leakage. |
