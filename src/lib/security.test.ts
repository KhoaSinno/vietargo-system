import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createUserSchema } from "../contracts/schemas";
import { signSessionToken, timingSafeStringEqual, verifySessionToken } from "./auth";
import { sanitizeRedirectPath, verifySameOrigin } from "./csrf";
import { checkRateLimit, resetRateLimitStore } from "./rate-limit";
import { sanitizeExcelCell, sanitizeFilenameSegment } from "./report-excel";
import { detectImageMagicBytes, validateAndSanitizeImage } from "./upload-validator";

describe("Phase 7 Security Hardening", () => {
  describe("CSRF & Open Redirect protection", () => {
    it("allows safe GET requests without Origin", () => {
      const req = new Request("https://app.vietargo.com/api/tracking?q=TEST1234", {
        method: "GET",
      });
      expect(verifySameOrigin(req)).toBe(true);
    });

    it("allows same-origin POST requests", () => {
      const req = new Request("https://app.vietargo.com/api/admin/shipments", {
        method: "POST",
        headers: {
          origin: "https://app.vietargo.com",
          "sec-fetch-site": "same-origin",
        },
      });
      expect(verifySameOrigin(req)).toBe(true);
    });

    it("allows same-origin POST requests behind HTTPS reverse proxy (Dokploy/Traefik)", () => {
      const req = new Request("http://0.0.0.0:3000/api/auth/login", {
        method: "POST",
        headers: {
          host: "app.vietargo.com",
          "x-forwarded-proto": "https",
          "x-forwarded-host": "app.vietargo.com",
          origin: "https://app.vietargo.com",
          "sec-fetch-site": "same-origin",
        },
      });
      expect(verifySameOrigin(req)).toBe(true);
    });

    it("rejects sibling-subdomain (same-site) POST requests from vietargo.com", () => {
      const req = new Request("https://app.vietargo.com/api/admin/shipments", {
        method: "POST",
        headers: {
          origin: "https://vietargo.com",
          "sec-fetch-site": "same-site",
        },
      });
      expect(verifySameOrigin(req)).toBe(false);
    });

    it("rejects cross-site POST requests and headerless POST requests", () => {
      const crossSite = new Request("https://app.vietargo.com/api/auth/login", {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          "sec-fetch-site": "cross-site",
        },
      });
      const noHeaders = new Request("https://app.vietargo.com/api/admin/users", {
        method: "POST",
      });
      expect(verifySameOrigin(crossSite)).toBe(false);
      expect(verifySameOrigin(noHeaders)).toBe(false);
    });

    it("blocks open-redirect payloads on login ?next=", () => {
      expect(sanitizeRedirectPath("/admin/shipments")).toBe("/admin/shipments");
      expect(sanitizeRedirectPath("//evil.com")).toBe("/admin");
      expect(sanitizeRedirectPath("https://evil.com/phish")).toBe("/admin");
      expect(sanitizeRedirectPath("/\\evil.com")).toBe("/admin");
      expect(sanitizeRedirectPath("/admin\r\nSet-Cookie: x=1")).toBe("/admin");
    });
  });

  describe("Sliding-window rate limiter", () => {
    it("enforces maxRequests and returns Retry-After when exceeded", () => {
      resetRateLimitStore();
      const cfg = { keyPrefix: "test", windowMs: 60_000, maxRequests: 3 };
      const t0 = 1_000_000;

      expect(checkRateLimit("1.2.3.4", cfg, t0).allowed).toBe(true);
      expect(checkRateLimit("1.2.3.4", cfg, t0 + 1000).allowed).toBe(true);
      expect(checkRateLimit("1.2.3.4", cfg, t0 + 2000).allowed).toBe(true);

      const blocked = checkRateLimit("1.2.3.4", cfg, t0 + 3000);
      expect(blocked.allowed).toBe(false);
      expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

      // Different IP is unaffected
      expect(checkRateLimit("5.6.7.8", cfg, t0 + 3000).allowed).toBe(true);

      // Allowed again after window expires
      expect(checkRateLimit("1.2.3.4", cfg, t0 + 61_000).allowed).toBe(true);
    });
  });

  describe("JWT tokenVersion & constant-time comparison", () => {
    it("preserves tokenVersion (tv) in signed JWTs", async () => {
      const token = await signSessionToken({
        userId: "user-1",
        email: "staff@vietargo.com",
        fullName: "Staff",
        role: "STAFF",
        tv: 3,
      });
      const verified = await verifySessionToken(token);
      expect(verified?.tv).toBe(3);
      expect(verified?.role).toBe("STAFF");
    });

    it("timingSafeStringEqual matches identical secrets and rejects different ones", () => {
      expect(timingSafeStringEqual("Sup3rS3cret!", "Sup3rS3cret!")).toBe(true);
      expect(timingSafeStringEqual("Sup3rS3cret!", "Sup3rS3cret?")).toBe(false);
      expect(timingSafeStringEqual("short", "much-longer-string")).toBe(false);
    });
  });

  describe("Strong password policy", () => {
    it("rejects weak passwords and accepts >= 10 char alphanumeric passwords", () => {
      expect(
        createUserSchema.safeParse({
          email: "a@vietargo.com",
          fullName: "Nguyen Van A",
          password: "short",
          role: "STAFF",
        }).success
      ).toBe(false);

      expect(
        createUserSchema.safeParse({
          email: "a@vietargo.com",
          fullName: "Nguyen Van A",
          password: "onlyletters",
          role: "STAFF",
        }).success
      ).toBe(false);

      expect(
        createUserSchema.safeParse({
          email: "a@vietargo.com",
          fullName: "Nguyen Van A",
          password: "VietArgo2026",
          role: "STAFF",
        }).success
      ).toBe(true);
    });
  });

  describe("Magic-byte image upload validation & EXIF stripping", () => {
    it("rejects spoofed text/HTML files disguised as images", async () => {
      const fakeJpg = Buffer.from("<html><script>alert(1)</script></html>");
      expect(detectImageMagicBytes(fakeJpg)).toBeNull();
      await expect(validateAndSanitizeImage(fakeJpg)).rejects.toThrow();
    });

    it("accepts and optimizes a valid PNG image into WebP cleanly", async () => {
      const validPng = await sharp({
        create: {
          width: 16,
          height: 16,
          channels: 3,
          background: { r: 33, g: 125, b: 61 },
        },
      })
        .png()
        .toBuffer();

      const sanitized = await validateAndSanitizeImage(validPng);
      expect(sanitized.mime).toBe("image/webp");
      expect(sanitized.ext).toBe("webp");
      expect(sanitized.width).toBe(16);
      expect(sanitized.height).toBe(16);
    });
  });

  describe("Excel Formula Injection & Content-Disposition sanitization", () => {
    it("prefixes dangerous formula cells with an apostrophe", () => {
      expect(sanitizeExcelCell("=HYPERLINK(\"http://evil.com\")")).toBe(
        "'=HYPERLINK(\"http://evil.com\")"
      );
      expect(sanitizeExcelCell("+1+1")).toBe("'+1+1");
      expect(sanitizeExcelCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
      expect(sanitizeExcelCell("VietArgo Charcoal")).toBe("VietArgo Charcoal");
    });

    it("sanitizes Content-Disposition filename segments", () => {
      expect(sanitizeFilenameSegment("VA-2026-001")).toBe("VA-2026-001");
      expect(sanitizeFilenameSegment('VA-01"; filename="evil.exe')).toBe("VA-01filenameevilexe");
    });
  });
});
