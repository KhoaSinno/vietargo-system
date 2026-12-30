/**
 * Cross-Site Request Forgery (CSRF) defense & open-redirect sanitization.
 *
 * Because `app.vietargo.com` is a subdomain of `vietargo.com` (WordPress),
 * `SameSite=Lax` cookies alone do NOT block requests originating from sibling
 * subdomains (`same-site`). Mutating API requests must strictly originate from
 * the exact same origin (`Sec-Fetch-Site: same-origin` + `Origin`/`Referer`).
 */

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function getExpectedOrigin(request: Request): string | null {
  try {
    const url = new URL(request.url);
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();
    const forwardedHost =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host")?.trim();

    if (forwardedHost) {
      const proto = forwardedProto || url.protocol.replace(":", "") || "https";
      return `${proto}://${forwardedHost}`;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function verifySameOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return true;
  }

  const expectedOrigin = getExpectedOrigin(request);
  if (!expectedOrigin) {
    return false;
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) {
    // Reject 'same-site' (sibling subdomains) and 'cross-site'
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

  // Reject mutating requests that send neither Origin nor Referer
  return false;
}

/**
 * Ensures post-login redirect paths are strictly relative to this origin.
 * Prevents open redirects such as `?next=//evil.com`, `?next=https://evil.com`,
 * or `?next=/\evil.com`.
 */
export function sanitizeRedirectPath(
  nextParam: string | null | undefined,
  fallback = "/admin"
): string {
  if (!nextParam) return fallback;
  const trimmed = nextParam.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\r") ||
    trimmed.includes("\n")
  ) {
    return fallback;
  }
  return trimmed;
}
