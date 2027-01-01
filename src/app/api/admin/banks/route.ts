import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { bankAccountSchema } from "@/lib/commercial/schemas";
import { ensureVietArgoCompanyDefaults } from "@/lib/commercial/bootstrap";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  await ensureVietArgoCompanyDefaults();
  const banks = await prisma.companyBankAccount.findMany({
    take: 100,
    orderBy: [{ isDefaultExport: "desc" }, { isDefaultVnd: "desc" }, { createdAt: "asc" }],
    include: { _count: { select: { documents: true } } },
  });

  return NextResponse.json({ banks });
}

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const raw = await request.json().catch(() => null);
  const parsed = bankAccountSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Thông tin tài khoản ngân hàng không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const created = await prisma.$transaction(async (tx) => {
    if (d.isDefaultExport) {
      await tx.companyBankAccount.updateMany({
        where: { isDefaultExport: true },
        data: { isDefaultExport: false },
      });
    }
    if (d.isDefaultVnd) {
      await tx.companyBankAccount.updateMany({
        where: { isDefaultVnd: true },
        data: { isDefaultVnd: false },
      });
    }
    return tx.companyBankAccount.create({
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
  return NextResponse.json({ bank: created }, { status: 201 });
}
