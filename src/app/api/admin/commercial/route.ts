import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { CommercialDocType, DomesticCategory, Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logSecurityEvent } from "@/lib/audit";
import {
  commercialDocUpsertSchema,
  DEFAULT_EXPORT_SC_CLAUSES,
  DEFAULT_REQUIRED_DOCS,
} from "@/lib/commercial/schemas";
import { calculateCommercialTotals } from "@/lib/commercial/deposit-calculator";
import {
  formatDomesticDocNumber,
  formatExportDocNumber,
} from "@/lib/commercial/doc-numbering";
import { ensureVietArgoCompanyDefaults } from "@/lib/commercial/bootstrap";

export const dynamic = "force-dynamic";

async function generateUniqueDocNumber(params: {
  scope: "EXPORT" | "DOMESTIC";
  docType: CommercialDocType;
  domesticCategory?: DomesticCategory | null;
  vietArgoSide: "SELLER" | "BUYER";
  issueDate: Date;
}): Promise<string> {
  const yearStart = new Date(params.issueDate.getFullYear(), 0, 1);
  const yearEnd = new Date(params.issueDate.getFullYear() + 1, 0, 1);
  const count = await prisma.commercialDocument.count({
    where: {
      scope: params.scope,
      issueDate: { gte: yearStart, lt: yearEnd },
    },
  });

  for (let offset = 1; offset <= 50; offset += 1) {
    const seq = count + offset;
    const candidate =
      params.scope === "DOMESTIC"
        ? formatDomesticDocNumber(
            params.domesticCategory || "GOODS_SELL",
            params.vietArgoSide,
            seq,
            params.issueDate
          )
        : formatExportDocNumber(params.docType, seq, params.issueDate);

    const exists = await prisma.commercialDocument.findUnique({
      where: { docNumber: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }

  return `${params.scope === "DOMESTIC" ? "TN" : "VIAG"}-${Date.now().toString().slice(-6)}`;
}

export async function GET(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  await ensureVietArgoCompanyDefaults();

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");
  const docType = searchParams.get("docType");
  const q = (searchParams.get("q") || "").trim();
  const rawLimit = Number(searchParams.get("limit") || 200);
  const rawOffset = Number(searchParams.get("offset") || 0);
  const take = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.trunc(rawLimit)), 500) : 200;
  const skip = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;

  const documents = await prisma.commercialDocument.findMany({
    take,
    skip,
    where: {
      ...(scope === "EXPORT" || scope === "DOMESTIC" ? { scope } : {}),
      ...(docType ? { docType: docType as CommercialDocType } : {}),
      ...(q
        ? {
            OR: [
              { docNumber: { contains: q, mode: "insensitive" } },
              {
                customer: {
                  companyName: { contains: q, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    include: {
      customer: { select: { id: true, companyName: true, country: true } },
      bankAccount: true,
      lines: { orderBy: { sortOrder: "asc" } },
    },
  });

  return NextResponse.json({ documents });
}

export async function POST(request: Request) {
  const auth = await requireRole(["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"]);
  if (auth.errorResponse) return auth.errorResponse;

  await ensureVietArgoCompanyDefaults();

  const raw = await request.json().catch(() => null);
  const parsed = commercialDocUpsertSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu chứng từ không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const issueDate = d.issueDate ? new Date(d.issueDate) : new Date();
  const validUntilDate = d.validUntilDate ? new Date(d.validUntilDate) : null;

  const docNumber =
    d.docNumber && d.docNumber.trim().length > 0
      ? d.docNumber.trim()
      : await generateUniqueDocNumber({
          scope: d.scope,
          docType: d.docType,
          domesticCategory: d.domesticCategory,
          vietArgoSide: d.vietArgoSide,
          issueDate,
        });

  const duplicate = await prisma.commercialDocument.findUnique({
    where: { docNumber },
    select: { id: true },
  });
  if (duplicate) {
    return NextResponse.json(
      { error: `Số chứng từ "${docNumber}" đã tồn tại. Vui lòng chọn số khác.` },
      { status: 409 }
    );
  }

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

  const requiredDocsJson =
    d.scope === "EXPORT"
      ? ((d.requiredDocsJson ?? DEFAULT_REQUIRED_DOCS) as unknown as Prisma.InputJsonValue)
      : undefined;

  const clausesJson =
    d.docType === "SALES_CONTRACT"
      ? ((d.clausesJson ?? DEFAULT_EXPORT_SC_CLAUSES) as unknown as Prisma.InputJsonValue)
      : d.clausesJson
        ? (d.clausesJson as unknown as Prisma.InputJsonValue)
        : undefined;

  const created = await prisma.commercialDocument.create({
    data: {
      docNumber,
      scope: d.scope,
      docType: d.docType,
      domesticCategory: d.domesticCategory ?? null,
      vietArgoSide: d.vietArgoSide,
      status: d.status,
      issueDate,
      validUntilDate,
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

      requiredDocsJson,
      clausesJson,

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
        d.overrideDepositActual && d.depositActualReceived !== undefined && d.depositActualReceived !== null
          ? d.depositActualReceived
          : null,
      balanceDueAmount: totals.balanceDueAmount,

      showSampleStamp: d.showSampleStamp,
      notes: d.notes || null,
      createdById: auth.session.userId,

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

  await logSecurityEvent({
    action: "COMMERCIAL_DOC_CREATED",
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    targetType: "CommercialDocument",
    targetId: created.id,
    request,
    metadata: {
      docNumber: created.docNumber,
      scope: created.scope,
      docType: created.docType,
      totalAmount: totals.totalAmount,
    },
  });

  revalidatePath("/admin/commercial");
  return NextResponse.json({ document: created }, { status: 201 });
}
