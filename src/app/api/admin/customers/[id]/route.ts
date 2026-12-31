import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { executeOrRequestDeletion } from "@/lib/deletion-guard";
import { prisma } from "@/lib/prisma";
import { logSecurityEvent } from "@/lib/audit";
import { customerSchema } from "@/lib/commercial/schemas";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const raw = await request.json().catch(() => null);
  const parsed = customerSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu khách hàng không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const updated = await prisma.customer.update({
    where: { id },
    data: {
      companyName: d.companyName,
      address: d.address,
      representativeName: d.representativeName,
      phone: d.phone,
      customerScope: d.customerScope,
      country: d.country || null,
      email: d.email || null,
      website: d.website || null,
      taxOrRegNumber: d.taxOrRegNumber || null,
      repTitle: d.repTitle || null,
      repIdCardNo: d.repIdCardNo || null,
      repIdCardDate: d.repIdCardDate || null,
      repIdCardPlace: d.repIdCardPlace || null,
      businessRegFirstDate: d.businessRegFirstDate || null,
      notes: d.notes || null,
    },
  });

  revalidatePath("/admin/catalog");
  revalidatePath("/admin/commercial");
  return NextResponse.json({ customer: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.customer.findUnique({
    where: { id },
    include: { _count: { select: { documents: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy khách hàng." }, { status: 404 });
  }
  if (existing._count.documents > 0) {
    return NextResponse.json(
      {
        error: `Không thể xóa khách hàng đang gắn với ${existing._count.documents} chứng từ/hợp đồng.`,
      },
      { status: 409 }
    );
  }

  return executeOrRequestDeletion({
    session: auth.session,
    request,
    targetType: "CUSTOMER",
    targetId: id,
    targetLabel: `Khách hàng ${existing.companyName}`,
    onDirectDelete: async () => {
      await prisma.customer.delete({ where: { id } });

      await logSecurityEvent({
        action: "CUSTOMER_DELETED",
        actorId: auth.session.userId,
        actorEmail: auth.session.email,
        actorRole: auth.session.role,
        targetType: "Customer",
        targetId: id,
        request,
        metadata: { companyName: existing.companyName },
      });

      revalidatePath("/admin/catalog");
      revalidatePath("/admin/commercial");
      return NextResponse.json({ deleted: true });
    },
  });
}
