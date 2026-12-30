import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { verifySameOrigin } from "@/lib/csrf";

const SESSION_COOKIE = "va_session";
const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.trim().length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET is missing in production.");
    }
    return new TextEncoder().encode("vietargo-dev-only-secret-do-not-use-in-prod");
  }
  return new TextEncoder().encode(secret);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  // 1. Cross-subdomain CSRF defense on all mutating API requests
  if (isApi && MUTATING_METHODS.has(request.method.toUpperCase())) {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { error: "Forbidden: invalid request origin" },
        { status: 403 }
      );
    }
  }

  // Allow auth endpoints (/api/auth/login, /api/auth/logout, /api/auth/me) after CSRF check
  if (pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  // 2. Require valid JWT for /admin/*, /api/admin/*, and /api/media/*
  const requiresAuth =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/admin") ||
    pathname.startsWith("/api/media");

  if (!requiresAuth) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    if (isApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  try {
    await jwtVerify(token, getSecret());
    return NextResponse.next();
  } catch {
    if (isApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/api/admin/:path*",
    "/api/media/:path*",
    "/api/auth/:path*",
  ],
};
