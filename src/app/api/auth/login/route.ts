import { NextResponse } from "next/server";
import { loginSchema } from "@/contracts/schemas";
import { logSecurityEvent } from "@/lib/audit";
import {
  attachSessionCookie,
  hashPassword,
  runDummyPasswordCheck,
  signSessionToken,
  timingSafeStringEqual,
  verifyPassword,
} from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";

async function bootstrapInitialSuperAdminIfEmpty(email: string, password: string) {
  const seedEmail = (process.env.SEED_SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  const seedPassword = process.env.SEED_SUPER_ADMIN_PASSWORD || "";
  if (!seedEmail || !seedPassword) return null;
  if (email !== seedEmail || !timingSafeStringEqual(password, seedPassword)) return null;

  const userCount = await prisma.user.count();
  if (userCount > 0) return null;

  const passwordHash = await hashPassword(seedPassword);
  const admin = await prisma.user.create({
    data: {
      email: seedEmail,
      fullName: "VietArgo Super Admin",
      passwordHash,
      role: "SUPER_ADMIN",
      isActive: true,
    },
  });

  // Seed default shipping lines & categories on first boot
  const lines = ["MSC", "Maersk", "CMA CGM", "COSCO", "ONE", "Hapag-Lloyd", "Evergreen"];
  for (const name of lines) {
    await prisma.shippingLine.upsert({ where: { name }, update: {}, create: { name } });
  }
  await prisma.productCategory.upsert({
    where: { id: "cat-charcoal" },
    update: {},
    create: { id: "cat-charcoal", name: "Than xuất khẩu", commodityType: "CHARCOAL" },
  });
  await prisma.productCategory.upsert({
    where: { id: "cat-fruit" },
    update: {},
    create: { id: "cat-fruit", name: "Trái cây xuất khẩu", commodityType: "FRUIT" },
  });
  await prisma.loadingLocation.upsert({
    where: { id: "loc-tra-vinh" },
    update: {},
    create: { id: "loc-tra-vinh", name: "Kho Trà Vinh", province: "Trà Vinh" },
  });

  return admin;
}

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);
    const ipLimit = checkRateLimit(clientIp, RATE_LIMITS.LOGIN_IP);
    if (!ipLimit.allowed) {
      await logSecurityEvent({
        action: "LOGIN_RATE_LIMITED",
        request,
        metadata: { scope: "ip" },
      });
      return rateLimitResponse(ipLimit.retryAfterSeconds);
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Chưa cấu hình DATABASE_URL trong .env." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu đăng nhập không hợp lệ" },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const emailLimit = checkRateLimit(email, RATE_LIMITS.LOGIN_EMAIL);
    if (!emailLimit.allowed) {
      await logSecurityEvent({
        action: "LOGIN_RATE_LIMITED",
        actorEmail: email,
        request,
        metadata: { scope: "email" },
      });
      return rateLimitResponse(emailLimit.retryAfterSeconds);
    }

    let user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      user = await bootstrapInitialSuperAdminIfEmpty(email, password);
    }

    if (!user || !user.isActive) {
      await runDummyPasswordCheck(password);
      await logSecurityEvent({
        action: "LOGIN_FAILED",
        actorEmail: email,
        request,
        metadata: { reason: !user ? "unknown_user" : "inactive_user" },
      });
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không đúng" },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await logSecurityEvent({
        action: "LOGIN_FAILED",
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        request,
        metadata: { reason: "invalid_password" },
      });
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không đúng" },
        { status: 401 }
      );
    }

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tv: user.tokenVersion,
    });

    await logSecurityEvent({
      action: "LOGIN_SUCCESS",
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      request,
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    });
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error("[POST /api/auth/login]", err);
    return NextResponse.json({ error: "Lỗi máy chủ khi đăng nhập" }, { status: 500 });
  }
}
