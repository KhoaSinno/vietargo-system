import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "./prisma";
import type { AppRole } from "./rbac";

export const SESSION_COOKIE_NAME = "va_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const USER_STATUS_CACHE_TTL_MS = 15_000; // 15 seconds

// Precomputed valid bcrypt hash (cost 12) for constant-time login checks on unknown emails
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEeO1N1qH6J8u3aX9w1sK6z8q3x2L9V6k2m";

export interface SessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: AppRole;
  tv?: number;
}

interface CachedUserStatus {
  isActive: boolean;
  role: AppRole;
  tokenVersion: number;
  expiresAt: number;
}

const userStatusCache = new Map<string, CachedUserStatus>();

export function invalidateUserSessionCache(userId: string): void {
  userStatusCache.delete(userId);
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getAuthSecretBytes(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.trim().length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET environment variable must be set (min 16 chars) in production.");
    }
    return new TextEncoder().encode("vietargo-dev-only-secret-do-not-use-in-prod");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function runDummyPasswordCheck(plain: string): Promise<void> {
  try {
    await bcrypt.compare(plain, DUMMY_BCRYPT_HASH);
  } catch {
    // Ignore
  }
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    fullName: payload.fullName,
    role: payload.role,
    tv: payload.tv ?? 0,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getAuthSecretBytes());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSecretBytes());
    if (!payload.sub || !payload.email || !payload.role) return null;
    const role = String(payload.role) as AppRole;
    if (
      role !== "SUPER_ADMIN" &&
      role !== "ADMIN" &&
      role !== "ACCOUNTANT" &&
      role !== "STAFF"
    ) {
      return null;
    }
    const tv = typeof payload.tv === "number" ? payload.tv : 0;
    return {
      userId: payload.sub,
      email: String(payload.email),
      fullName: String(payload.fullName || payload.email),
      role,
      tv,
    };
  } catch {
    return null;
  }
}

async function getLiveUserStatus(userId: string): Promise<CachedUserStatus | null> {
  const now = Date.now();
  const cached = userStatusCache.get(userId);
  if (cached && cached.expiresAt > now) {
    return cached;
  }

  if (!isDatabaseConfigured()) {
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { isActive: true, role: true, tokenVersion: true },
  });

  if (!dbUser) {
    userStatusCache.delete(userId);
    return null;
  }

  const status: CachedUserStatus = {
    isActive: dbUser.isActive,
    role: dbUser.role as AppRole,
    tokenVersion: dbUser.tokenVersion,
    expiresAt: now + USER_STATUS_CACHE_TTL_MS,
  };
  userStatusCache.set(userId, status);
  return status;
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await verifySessionToken(token);
  if (!session) return null;

  // Verify user has not been deactivated, demoted, or had tokens revoked
  if (isDatabaseConfigured()) {
    const live = await getLiveUserStatus(session.userId);
    if (
      !live ||
      !live.isActive ||
      live.tokenVersion !== (session.tv ?? 0) ||
      live.role !== session.role
    ) {
      return null;
    }
  }

  return session;
}

export async function requireRole(
  allowedRoles: readonly AppRole[]
): Promise<{ session: SessionPayload; errorResponse?: never } | { session?: never; errorResponse: NextResponse }> {
  const session = await getServerSession();
  if (!session) {
    const res = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    clearSessionCookie(res);
    return { errorResponse: res };
  }
  if (!allowedRoles.includes(session.role)) {
    return {
      errorResponse: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { session };
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
