import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { updateUserSchema } from "@/contracts/schemas";
import { logSecurityEvent } from "@/lib/audit";
import { hashPassword, invalidateUserSessionCache, requireRole } from "@/lib/auth";
import { noStoreJson } from "@/lib/http-cache";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "DATABASE_URL chưa được cấu hình" }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật không hợp lệ" },
        { status: 400 }
      );
    }

    // Strictly protect SUPER_ADMIN accounts from any modification
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!targetUser) {
      return NextResponse.json({ error: "Không tìm thấy tài khoản" }, { status: 404 });
    }
    if (targetUser.role === "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Tài khoản Super Admin được bảo vệ, không thể chỉnh sửa" },
        { status: 403 }
      );
    }

    const data: {
      fullName?: string;
      role?: "ADMIN" | "ACCOUNTANT" | "STAFF";
      isActive?: boolean;
      passwordHash?: string;
      tokenVersion?: { increment: number };
    } = {};

    const shouldRevokeSessions =
      parsed.data.role !== undefined ||
      parsed.data.isActive !== undefined ||
      Boolean(parsed.data.password);

    if (parsed.data.fullName !== undefined) data.fullName = parsed.data.fullName;
    if (parsed.data.role !== undefined) data.role = parsed.data.role;
    if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;
    if (parsed.data.password) data.passwordHash = await hashPassword(parsed.data.password);
    if (shouldRevokeSessions) data.tokenVersion = { increment: 1 };

    const updated = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (shouldRevokeSessions) {
      invalidateUserSessionCache(id);
    }

    await logSecurityEvent({
      action: shouldRevokeSessions ? "USER_REVOKED" : "USER_UPDATED",
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      targetType: "User",
      targetId: updated.id,
      request,
      metadata: {
        roleChanged: parsed.data.role !== undefined,
        activeChanged: parsed.data.isActive !== undefined,
        passwordReset: Boolean(parsed.data.password),
      },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/users");
    return noStoreJson({ user: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/users/:id]", err);
    return NextResponse.json({ error: "Không thể cập nhật tài khoản" }, { status: 500 });
  }
}
