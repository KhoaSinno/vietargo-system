import { NextResponse } from "next/server";
import { updateUserSchema } from "@/contracts/schemas";
import { hashPassword, requireRole } from "@/lib/auth";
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

    // Prevent Super Admin from accidentally deactivating themselves
    if (id === auth.session.userId && parsed.data.isActive === false) {
      return NextResponse.json(
        { error: "Không thể tự vô hiệu hóa tài khoản Super Admin đang đăng nhập" },
        { status: 400 }
      );
    }

    const data: {
      fullName?: string;
      role?: "SUPER_ADMIN" | "ADMIN" | "STAFF";
      isActive?: boolean;
      passwordHash?: string;
    } = {};

    if (parsed.data.fullName !== undefined) data.fullName = parsed.data.fullName;
    if (parsed.data.role !== undefined) data.role = parsed.data.role;
    if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;
    if (parsed.data.password) data.passwordHash = await hashPassword(parsed.data.password);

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

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/users/:id]", err);
    return NextResponse.json({ error: "Không thể cập nhật tài khoản" }, { status: 500 });
  }
}
