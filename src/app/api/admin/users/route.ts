import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createUserSchema } from "@/contracts/schemas";
import { logSecurityEvent } from "@/lib/audit";
import { hashPassword, requireRole } from "@/lib/auth";
import { noStoreJson } from "@/lib/http-cache";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireRole(["SUPER_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  const users = await prisma.user.findMany({
    take: 200,
    where: { role: { not: "SUPER_ADMIN" } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  return noStoreJson({ users });
}

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu tài khoản không hợp lệ" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (existing) {
      return NextResponse.json({ error: "Email này đã tồn tại" }, { status: 409 });
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const created = await prisma.user.create({
      data: {
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        role: parsed.data.role,
        passwordHash,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await logSecurityEvent({
      action: "USER_CREATED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      targetType: "User",
      targetId: created.id,
      request,
      metadata: { role: created.role, email: created.email },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/users");
    return noStoreJson({ user: created }, 201);
  } catch (err) {
    console.error("[POST /api/admin/users]", err);
    return NextResponse.json({ error: "Không thể tạo tài khoản" }, { status: 500 });
  }
}
