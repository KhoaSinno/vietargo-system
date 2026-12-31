import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { bankAccountSchema } from "@/lib/commercial/schemas";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const raw = await request.json().catch(() => null);
  const parsed = bankAccountSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Thông tin tài khoản ngân hàng không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const updated = await prisma.$transaction(async (tx) => {
    if (d.isDefaultExport) {
      await tx.companyBankAccount.updateMany({
        where: { isDefaultExport: true, id: { not: id } },
        data: { isDefaultExport: false },
      });
    }
    if (d.isDefaultVnd) {
      await tx.companyBankAccount.updateMany({
        where: { isDefaultVnd: true, id: { not: id } },
        data: { isDefaultVnd: false },
      });
    }
    return tx.companyBankAccount.update({
      where: { id },
      data: {
        label: d.label,
        bankNameEn: d.bankNameEn,
        bankNameVn: d.bankNameVn || null,
        branchName: d.branchName || null,
        beneficiaryEn: d.beneficiaryEn,
        beneficiaryVn: d.beneficiaryVn || null,
        accountNumber: d.accountNumber,
        currency: d.currency,
        swiftCode: d.swiftCode || null,
        bankAddressEn: d.bankAddressEn || null,
        bankAddressVn: d.bankAddressVn || null,
        isDefaultExport: d.isDefaultExport,
        isDefaultVnd: d.isDefaultVnd,
        isActive: d.isActive,
      },
    });
  });

  revalidatePath("/admin/commercial");
  return NextResponse.json({ bank: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.companyBankAccount.findUnique({
    where: { id },
    include: { _count: { select: { documents: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy tài khoản ngân hàng." }, { status: 404 });
  }
  if (existing._count.documents > 0) {
    return NextResponse.json(
      {
        error: `Không thể xóa tài khoản đang được gắn trên ${existing._count.documents} chứng từ PI/CI.`,
      },
      { status: 409 }
    );
  }

  await prisma.companyBankAccount.delete({ where: { id } });
  revalidatePath("/admin/commercial");
  return NextResponse.json({ deleted: true });
}
