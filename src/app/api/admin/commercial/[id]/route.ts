import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { executeOrRequestDeletion } from "@/lib/deletion-guard";
import { prisma } from "@/lib/prisma";
import { logSecurityEvent } from "@/lib/audit";
import { commercialDocUpsertSchema } from "@/lib/commercial/schemas";
import { calculateCommercialTotals } from "@/lib/commercial/deposit-calculator";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const document = await prisma.commercialDocument.findUnique({
    where: { id },
    include: {
      customer: true,
      bankAccount: true,
      lines: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!document) {
    return NextResponse.json({ error: "Không tìm thấy chứng từ." }, { status: 404 });
  }

  return NextResponse.json({ document });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.commercialDocument.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy chứng từ." }, { status: 404 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = commercialDocUpsertSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu chứng từ không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const totals = calculateCommercialTotals({
    lines: d.lines.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice })),
    currency: d.currency,
    taxMode: d.taxMode,
    taxValue: d.taxValue,
    depositMode: d.depositMode,
    depositRateOrFixed: d.depositRateOrFixed,
    inheritedDepositExpected: d.inheritedDepositExpected,
    overrideDepositActual: d.overrideDepositActual,
    depositActualReceived: d.depositActualReceived,
  });

  const updated = await prisma.$transaction(async (tx) => {
    await tx.commercialDocumentLine.deleteMany({ where: { documentId: id } });
    return tx.commercialDocument.update({
      where: { id },
      data: {
        docNumber: d.docNumber?.trim() || existing.docNumber,
        scope: d.scope,
        docType: d.docType,
        domesticCategory: d.domesticCategory ?? null,
        vietArgoSide: d.vietArgoSide,
        status: d.status,
        issueDate: d.issueDate ? new Date(d.issueDate) : existing.issueDate,
        validUntilDate: d.validUntilDate ? new Date(d.validUntilDate) : null,
        customerId: d.customerId || null,
        supplierId: d.supplierId || null,
        shipmentId: d.shipmentId || null,
        parentDocId: d.parentDocId || null,
        bankAccountId: d.bankAccountId || null,
        counterpartySnapshot: d.counterpartySnapshot as unknown as Prisma.InputJsonValue,

        incoterm: d.incoterm,
        portOfLoading: d.portOfLoading || "HO CHI MINH PORT, VIETNAM",
        portOfDischarge: d.portOfDischarge || "TBA",
        placeOfDelivery: d.placeOfDelivery || "TBA",
        vesselVoyageFlag: d.vesselVoyageFlag || "TBA",
        countryOfOrigin: d.countryOfOrigin || "Vietnam",
        goodsDescription: d.goodsDescription || null,
        notifyParty: d.notifyParty || null,
        paymentMethod: d.paymentMethod,
        paymentTermText: d.paymentTermText || null,
        paymentDays: d.paymentDays ?? null,

        requiredDocsJson: d.requiredDocsJson
          ? (d.requiredDocsJson as unknown as Prisma.InputJsonValue)
          : undefined,
        clausesJson: d.clausesJson
          ? (d.clausesJson as unknown as Prisma.InputJsonValue)
          : undefined,

        currency: d.currency,
        subtotalAmount: totals.subtotalAmount,
        taxMode: d.taxMode,
        taxValue: d.taxValue,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,

        depositMode: d.depositMode,
        depositRateOrFixed: d.depositRateOrFixed,
        depositExpectedAmount: totals.depositExpectedAmount,
        overrideDepositActual: d.overrideDepositActual,
        depositActualReceived:
          d.overrideDepositActual &&
          d.depositActualReceived !== undefined &&
          d.depositActualReceived !== null
            ? d.depositActualReceived
            : null,
        balanceDueAmount: totals.balanceDueAmount,

        showSampleStamp: d.showSampleStamp,
        notes: d.notes || null,

        lines: {
          create: d.lines.map((line, idx) => ({
            sortOrder: idx + 1,
            itemName: line.itemName,
            specification: line.specification || null,
            unitLabel: line.unitLabel,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            lineTotal: totals.lineTotals[idx] ?? 0,
          })),
        },
      },
      include: {
        customer: { select: { id: true, companyName: true, country: true } },
        bankAccount: true,
        lines: { orderBy: { sortOrder: "asc" } },
      },
    });
  });

  await logSecurityEvent({
    action: "COMMERCIAL_DOC_UPDATED",
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    targetType: "CommercialDocument",
    targetId: id,
    request,
    metadata: { docNumber: updated.docNumber, totalAmount: totals.totalAmount },
  });

  revalidatePath("/admin/commercial");
  return NextResponse.json({ document: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.commercialDocument.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy chứng từ." }, { status: 404 });
  }

  return executeOrRequestDeletion({
    session: auth.session,
    request,
    targetType: "COMMERCIAL_DOCUMENT",
    targetId: id,
    targetLabel: `Chứng từ ${existing.docNumber} (${existing.docType})`,
    onDirectDelete: async () => {
      await prisma.commercialDocument.delete({ where: { id } });

      await logSecurityEvent({
        action: "COMMERCIAL_DOC_DELETED",
        actorId: auth.session.userId,
        actorEmail: auth.session.email,
        actorRole: auth.session.role,
        targetType: "CommercialDocument",
        targetId: id,
        request,
        metadata: { docNumber: existing.docNumber, docType: existing.docType },
      });

      revalidatePath("/admin/commercial");
      return NextResponse.json({ deleted: true });
    },
  });
}
