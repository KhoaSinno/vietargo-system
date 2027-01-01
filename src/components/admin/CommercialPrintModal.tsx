"use client";

import React, { useState } from "react";
import { Download, Printer, X } from "lucide-react";
import { isTbaValue, resolveIncotermsLogistics } from "@/lib/commercial/incoterms";
import {
  formatUsdAmount,
  usdToEnglishWords,
  vndToVietnameseWords,
} from "@/lib/commercial/number-to-words";
import type {
  ContractClauseItem,
  CounterpartySnapshot,
  RequiredDocItem,
} from "@/lib/commercial/schemas";
import type { BankAccountRow } from "./BankAccountsManager";

export interface CompanyProfileDto {
  id: string;
  nameEn: string;
  nameVn: string;
  addressEn: string;
  addressVn: string;
  taxId: string;
  phone: string;
  email: string;
  website: string;
  attnName: string;
  representativeNameVn: string;
  representativeNameEn: string;
  representativeTitleEn: string;
  representativeTitleVn: string;
  repIdCardNo: string | null;
  repIdCardDate: string | null;
  repIdCardPlace: string | null;
}

export interface CommercialDocLineDto {
  id: string;
  sortOrder: number;
  itemName: string;
  specification: string | null;
  unitLabel: string;
  quantity: string | number;
  unitPrice: string | number;
  lineTotal: string | number;
}

export interface CommercialDocDto {
  id: string;
  docNumber: string;
  scope: "EXPORT" | "DOMESTIC";
  docType:
    | "PRICE_QUOTATION"
    | "PROFORMA_INVOICE"
    | "COMMERCIAL_INVOICE"
    | "SALES_CONTRACT"
    | "DOMESTIC_BUNDLE";
  domesticCategory: "SERVICE_BUY" | "GOODS_BUY" | "GOODS_SELL" | null;
  vietArgoSide: "SELLER" | "BUYER";
  status: "DRAFT" | "ISSUED" | "SIGNED" | "CANCELLED";
  issueDate: string;
  validUntilDate: string | null;
  customerId: string | null;
  supplierId: string | null;
  shipmentId: string | null;
  parentDocId: string | null;
  bankAccountId: string | null;
  bankAccount: BankAccountRow | null;
  counterpartySnapshot: CounterpartySnapshot;
  incoterm: string;
  portOfLoading: string | null;
  portOfDischarge: string | null;
  placeOfDelivery: string | null;
  vesselVoyageFlag: string | null;
  countryOfOrigin: string;
  goodsDescription: string | null;
  notifyParty: string | null;
  paymentMethod: "TT" | "LC" | "DOMESTIC_TRANSFER";
  paymentTermText: string | null;
  paymentDays: number | null;
  requiredDocsJson: RequiredDocItem[] | null;
  clausesJson: ContractClauseItem[] | null;
  currency: "USD" | "VND";
  subtotalAmount: string | number;
  taxMode: "PERCENT" | "FIXED_AMOUNT";
  taxValue: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
  depositMode: "PERCENT" | "FIXED_AMOUNT";
  depositRateOrFixed: string | number;
  depositExpectedAmount: string | number;
  overrideDepositActual: boolean;
  depositActualReceived: string | number | null;
  balanceDueAmount: string | number;
  showSampleStamp: boolean;
  notes: string | null;
  lines: CommercialDocLineDto[];
}

interface CommercialPrintModalProps {
  doc: CommercialDocDto | null;
  company: CompanyProfileDto;
  onClose: () => void;
}

function docTitleAndNo(docType: CommercialDocDto["docType"]) {
  switch (docType) {
    case "PROFORMA_INVOICE":
      return { title: "PROFORMA INVOICE", noLabel: "PI No" };
    case "COMMERCIAL_INVOICE":
      return { title: "COMMERCIAL INVOICE", noLabel: "INVOICE No" };
    case "SALES_CONTRACT":
      return { title: "SALES CONTRACT", noLabel: "CONTRACT No" };
    default:
      return { title: "PRICE QUOTATION", noLabel: "QUOTATION No" };
  }
}

export function CommercialPrintModal({
  doc,
  company,
  onClose,
}: CommercialPrintModalProps) {
  const [showStamp, setShowStamp] = useState(true);
  if (!doc) return null;

  const cp = doc.counterpartySnapshot || ({} as CounterpartySnapshot);
  const issueDate = new Date(doc.issueDate);
  const enDate = issueDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "2-digit",
  });
  const vnDate = `ngày ${String(issueDate.getDate()).padStart(2, "0")} tháng ${String(issueDate.getMonth() + 1).padStart(2, "0")} năm ${issueDate.getFullYear()}`;

  const totalNum = Number(doc.totalAmount);
  const subtotalNum = Number(doc.subtotalAmount);
  const taxNum = Number(doc.taxAmount);
  const depositExpNum = Number(doc.depositExpectedAmount);
  const depositActualNum =
    doc.overrideDepositActual && doc.depositActualReceived !== null
      ? Number(doc.depositActualReceived)
      : depositExpNum;
  const balanceDueNum = Number(doc.balanceDueAmount);
  const shortfallNum = Math.max(0, Math.round((depositExpNum - depositActualNum) * 100) / 100);

  const logistics = resolveIncotermsLogistics({
    incoterm: doc.incoterm,
    portOfLoading: doc.portOfLoading,
    portOfDischarge: doc.portOfDischarge,
    placeOfDelivery: doc.placeOfDelivery,
    vesselVoyageFlag: doc.vesselVoyageFlag,
  });

  const checkedDocs = (doc.requiredDocsJson || []).filter((d) => d.checked && d.label);

  // Domestic side swap
  const vaParty = {
    name: company.nameVn,
    address: company.addressVn,
    taxId: company.taxId,
    phone: company.phone,
    repName: company.representativeNameVn,
    repTitle: company.representativeTitleVn,
  };
  const otherParty = {
    name: cp.companyName,
    address: cp.address,
    taxId: cp.taxOrRegNumber,
    phone: cp.phone,
    repName: cp.representativeName,
    repTitle: cp.repTitle || "Đại diện",
  };
  const seller = doc.vietArgoSide === "SELLER" ? vaParty : otherParty;
  const buyer = doc.vietArgoSide === "SELLER" ? otherParty : vaParty;
  const paymentDays = doc.paymentDays ?? (doc.vietArgoSide === "SELLER" ? 30 : 180);

  return (
    <div className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-slate-900/60 p-2 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-xs sm:p-3 print:static print:block print:h-auto print:bg-white print:p-0">
      {/* Toolbar (hidden on print) */}
      <div className="mx-auto mb-2.5 flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 shadow-md sm:mb-3 sm:px-4 sm:py-2.5 print:hidden">
        <div className="min-w-0 text-xs font-bold text-[#0d1b2a] sm:text-sm">
          Xem trước A4 · <span className="text-[#217d3d]">{doc.docNumber}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {doc.scope === "EXPORT" && (
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 sm:min-h-0">
              <input
                type="checkbox"
                checked={showStamp}
                onChange={(e) => setShowStamp(e.target.checked)}
              />
              Mộc đỏ &amp; Chữ ký
            </label>
          )}
          <a
            href={`/api/admin/commercial/${doc.id}/docx?stamp=${showStamp ? "1" : "0"}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#217d3d] bg-[#eef7f1] px-3 py-1.5 text-xs font-semibold text-[#217d3d] hover:bg-[#dcf0e3] sm:min-h-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tải file Word (.docx)</span>
            <span className="sm:hidden">.docx</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#217d3d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#196330] sm:min-h-0 sm:px-3.5"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">In / Xuất PDF A4</span>
            <span className="sm:hidden">In PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem trước"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 sm:min-h-0 sm:min-w-0 sm:p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable A4 sheet (horizontal pan enabled on < md so 210mm layout stays crisp) */}
      <div className="mx-auto w-full max-w-[210mm] flex-1 overflow-auto overscroll-contain rounded-xl bg-white shadow-xl print:max-w-none print:overflow-visible print:rounded-none print:shadow-none">
        <div className="min-w-[680px] sm:min-w-0">
        {doc.scope === "EXPORT" ? (
          <div className="relative min-h-[275mm] overflow-hidden p-5 text-[11px] leading-snug text-[#0d1b2a] print:p-0">
            {/* Centered Faded Lotus Watermark (exact match to client Word template) */}
            <img
              src="/images/templates/vietargo-watermark.png"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 z-0 w-[340px] -translate-x-1/2 -translate-y-1/2 opacity-[0.12]"
            />

            <div className="relative z-10 flex min-h-[268mm] flex-col">
              {/* Official Forest Green Header Banner (#1C6A34) */}
              <div className="flex items-center justify-between bg-[#1c6a34] px-5 py-3 text-white">
                <div className="flex items-center gap-4">
                  <img
                    src="/images/templates/vietargo-logo-white.png"
                    alt="VietArgo"
                    className="h-14 w-auto object-contain"
                  />
                  <div className="text-xs font-bold uppercase tracking-wide text-white">
                    {company.nameEn}
                  </div>
                </div>
                <h1 className="text-right text-2xl font-extrabold tracking-wide text-white">
                  {docTitleAndNo(doc.docType).title}
                </h1>
              </div>

              {/* Official 4-Row Soft Mint (#ECFAF0) Party & Logistics Grid */}
              <div className="mt-2.5 border border-slate-800 bg-[#ecfaf0]/90 text-[10.5px]">
                {/* Row 1 */}
                <div className="grid grid-cols-2 border-b border-slate-800">
                  <div className="border-r border-slate-800 p-2">
                    <div className="font-bold">SHIPPER / EXPORTER</div>
                    <div className="font-bold uppercase">{company.nameEn}</div>
                    <div>Add: {company.addressEn}</div>
                    <div>
                      VNBN: {company.taxId} &nbsp;&nbsp; Tel: {company.phone}
                    </div>
                    <div>Email: {company.email}</div>
                  </div>
                  <div className="space-y-0.5 p-2">
                    <div>
                      <strong>{docTitleAndNo(doc.docType).noLabel}:</strong>{" "}
                      <span className="font-bold">{doc.docNumber}</span>
                    </div>
                    <div>
                      <strong>DATE:</strong>{" "}
                      {`${String(issueDate.getDate()).padStart(2, "0")}/${String(issueDate.getMonth() + 1).padStart(2, "0")}/${issueDate.getFullYear()}`}
                    </div>
                    <div>
                      <strong>CONTRACT No.:</strong>{" "}
                      {doc.docType === "SALES_CONTRACT" ? doc.docNumber : "TBA"}
                    </div>
                    <div>
                      <strong>Terms of Delivery:</strong>{" "}
                      <span className="font-bold">
                        {logistics.termsOfDeliveryLabel} (Incoterms® 2020)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Row 2 */}
                <div className="grid grid-cols-2 border-b border-slate-800">
                  <div className="border-r border-slate-800 p-2">
                    <div className="font-bold">CONSIGNEE / IMPORTER</div>
                    <div className="font-bold uppercase">{cp.companyName}</div>
                    {cp.address && <div>Add: {cp.address}</div>}
                    {cp.taxOrRegNumber && <div>Business reg. No: {cp.taxOrRegNumber}</div>}
                    {cp.representativeName && (
                      <div>
                        ATTN: {cp.representativeName}
                        {cp.repTitle ? ` (${cp.repTitle})` : ""}
                      </div>
                    )}
                    {(cp.phone || cp.email) && (
                      <div>
                        {cp.phone ? `Phone: ${cp.phone}` : ""}{" "}
                        {cp.email ? `  Email: ${cp.email}` : ""}
                      </div>
                    )}
                    {cp.website && <div>Website: {cp.website}</div>}
                  </div>
                  <div className="p-2">
                    <div className="font-bold">
                      PAYMENT TERM: {doc.paymentMethod === "LC" ? "Irrevocable L/C" : "TT"}
                    </div>
                    <div className="whitespace-pre-line text-[10px]">
                      {doc.paymentTermText ||
                        "- The Buyer transfers deposit to the Seller; after 15-21 days the Seller will arrange cargo and ship to the Buyer."}
                    </div>
                  </div>
                </div>

                {/* Row 3 */}
                <div className="grid grid-cols-2 border-b border-slate-800">
                  <div className="border-r border-slate-800 p-2">
                    <div className="font-bold">NOTIFY PARTY</div>
                    <div>{doc.notifyParty || "SAME AS CONSIGNEE"}</div>
                  </div>
                  <div className="p-2">
                    <div className="font-bold">DOCUMENTS REQUIRED</div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px]">
                      {checkedDocs.map((item, idx) => (
                        <span key={item.key} className="whitespace-nowrap">
                          {idx + 1}. {item.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Row 4 */}
                <div className="grid grid-cols-2">
                  <div className="border-r border-slate-800 p-2">
                    <div>
                      <strong>PORT OF LOADING:</strong>{" "}
                      <span className={isTbaValue(logistics.portOfLoading) ? "font-normal" : "font-semibold"}>
                        {logistics.portOfLoading}
                      </span>
                    </div>
                    <div>
                      <strong>VESSEL/VOYAGE/FLAG:</strong>{" "}
                      <span className={isTbaValue(logistics.vesselVoyageFlag) ? "font-normal" : "font-semibold"}>
                        {logistics.vesselVoyageFlag}
                      </span>
                    </div>
                  </div>
                  <div className="p-2">
                    <div>
                      <strong>PORT OF DISCHARGE:</strong>{" "}
                      <span className={isTbaValue(logistics.portOfDischarge) ? "font-normal" : "font-semibold"}>
                        {logistics.portOfDischarge}
                      </span>
                    </div>
                    <div>
                      <strong>PLACE OF DELIVERY:</strong>{" "}
                      <span className={isTbaValue(logistics.placeOfDelivery) ? "font-normal" : "font-semibold"}>
                        {logistics.placeOfDelivery}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Official Forest Green Items Table (#1C6A34) */}
              <table className="mt-3 w-full border-collapse border border-slate-800 text-[10.5px]">
                <thead>
                  <tr className="bg-[#1c6a34] text-white">
                    <th className="w-10 border border-slate-800 px-2 py-1.5 text-center">No.</th>
                    <th className="border border-slate-800 px-2 py-1.5 text-left">
                      Description of goods / services
                    </th>
                    <th className="border border-slate-800 px-2 py-1.5 text-center">Unit</th>
                    <th className="border border-slate-800 px-2 py-1.5 text-right">Quantity</th>
                    <th className="border border-slate-800 px-2 py-1.5 text-right">
                      Unit price ({doc.currency})
                    </th>
                    <th className="border border-slate-800 px-2 py-1.5 text-right">
                      Amount ({doc.currency})
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {doc.lines.map((line, i) => (
                    <tr key={line.id || i}>
                      <td className="border border-slate-800 bg-[#1c6a34] px-2 py-1.5 text-center font-bold text-white">
                        {i + 1}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5">
                        <div className="font-semibold">{line.itemName}</div>
                        {line.specification && (
                          <div className="text-[10px] text-slate-600">{line.specification}</div>
                        )}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-center">
                        {line.unitLabel}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right">
                        {Number(line.quantity).toLocaleString("en-US", { maximumFractionDigits: 3 })}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right">
                        {formatUsdAmount(Number(line.unitPrice))}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 text-right font-semibold">
                        {formatUsdAmount(Number(line.lineTotal))}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#1c6a34] font-bold text-white">
                    <td colSpan={5} className="border border-slate-800 px-2 py-1.5 text-right">
                      {logistics.totalRowLabel}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-right">
                      {formatUsdAmount(totalNum)}
                    </td>
                  </tr>
                  {(doc.docType === "PROFORMA_INVOICE" ||
                    doc.docType === "COMMERCIAL_INVOICE" ||
                    doc.docType === "SALES_CONTRACT") &&
                    (depositExpNum > 0 || doc.overrideDepositActual) && (
                      <>
                        <tr>
                          <td colSpan={5} className="border border-slate-800 px-2 py-1 text-right font-semibold">
                            {doc.docType === "COMMERCIAL_INVOICE" && doc.overrideDepositActual
                              ? `LESS: DEPOSIT ACTUALLY RECEIVED (Expected ${formatUsdAmount(depositExpNum)}, Bank Fee Shortfall ${formatUsdAmount(shortfallNum)})`
                              : doc.depositMode === "PERCENT"
                                ? `DEPOSIT (${Number(doc.depositRateOrFixed)}%)`
                                : "DEPOSIT AMOUNT"}
                          </td>
                          <td className="border border-slate-800 px-2 py-1 text-right font-semibold">
                            {formatUsdAmount(depositActualNum)}
                          </td>
                        </tr>
                        <tr className="bg-[#ecfaf0] font-bold">
                          <td colSpan={5} className="border border-slate-800 px-2 py-1.5 text-right">
                            BALANCE DUE ({doc.currency})
                          </td>
                          <td className="border border-slate-800 px-2 py-1.5 text-right text-[#1c6a34]">
                            {formatUsdAmount(balanceDueNum)}
                          </td>
                        </tr>
                      </>
                    )}
                </tbody>
              </table>

              <div className="mt-2.5 text-[10.5px]">
                <strong>Say in words:</strong>{" "}
                {usdToEnglishWords(
                  doc.docType === "COMMERCIAL_INVOICE" && depositExpNum > 0
                    ? balanceDueNum
                    : totalNum,
                  true
                )}
                .
              </div>

              <div className="mt-1 text-[10.5px]">
                Country of origin: {doc.countryOfOrigin || "Vietnam"}. Goods:{" "}
                {doc.goodsDescription ||
                  "wood charcoal in 100% new cartons; packaging design provided and approved by the Consignee."}
              </div>

              <div className="mt-1 text-[10px] italic text-slate-700">
                Key notes: All expenses and charges relating to payment inside Vietnam are at the
                Seller&apos;s account. All expenses and banking charges outside Vietnam are at the
                Buyer&apos;s account.
              </div>

              {/* Official 2-Column BANK ACCOUNT Table */}
              {doc.bankAccount &&
                (doc.docType === "PROFORMA_INVOICE" ||
                  doc.docType === "COMMERCIAL_INVOICE" ||
                  doc.docType === "SALES_CONTRACT") && (
                  <table className="mt-3 w-full border-collapse border border-slate-800 text-[10.5px]">
                    <thead>
                      <tr className="bg-[#1c6a34] text-white">
                        <th colSpan={2} className="border border-slate-800 px-2 py-1 text-center font-bold">
                          BANK ACCOUNT
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="w-[28%] border border-slate-800 px-2 py-1 font-bold">BENEFICIARY</td>
                        <td className="border border-slate-800 px-2 py-1">{doc.bankAccount.beneficiaryEn}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-800 px-2 py-1 font-bold">BANK NAME</td>
                        <td className="border border-slate-800 px-2 py-1">{doc.bankAccount.bankNameEn}</td>
                      </tr>
                      {doc.bankAccount.swiftCode && (
                        <tr>
                          <td className="border border-slate-800 px-2 py-1 font-bold">SWIFT CODE</td>
                          <td className="border border-slate-800 px-2 py-1 font-mono">{doc.bankAccount.swiftCode}</td>
                        </tr>
                      )}
                      <tr>
                        <td className="border border-slate-800 px-2 py-1 font-bold">ACCOUNT No.</td>
                        <td className="border border-slate-800 px-2 py-1 font-mono font-bold">
                          {doc.bankAccount.accountNumber}
                        </td>
                      </tr>
                      {doc.bankAccount.bankAddressEn && (
                        <tr>
                          <td className="border border-slate-800 px-2 py-1 font-bold">BANK ADDRESS</td>
                          <td className="border border-slate-800 px-2 py-1">{doc.bankAccount.bankAddressEn}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

              {/* Sales Contract Clauses */}
              {doc.docType === "SALES_CONTRACT" && doc.clausesJson && doc.clausesJson.length > 0 && (
                <div className="mt-3 space-y-1.5 text-[10px]">
                  {doc.clausesJson.map((cl, idx) => (
                    <div key={idx}>
                      <div className="font-bold">{cl.title}</div>
                      <div className="text-slate-700">{cl.body}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Signature Block with Exact Red Stamp & Director Signature */}
              <div className="mt-5 grid grid-cols-2 text-center text-[11px]">
                <div>
                  {doc.docType === "SALES_CONTRACT" && (
                    <>
                      <div className="font-bold">FOR AND ON BEHALF OF THE BUYER</div>
                      <div className="mt-16 font-bold">
                        {cp.representativeName || "Authorized Signature"}
                      </div>
                    </>
                  )}
                </div>
                <div className="flex flex-col items-center">
                  <div className="font-bold">FOR AND ON BEHALF OF THE SELLER</div>
                  {showStamp ? (
                    <img
                      src="/images/templates/vietargo-stamp-signature.png"
                      alt="VietArgo Company Stamp & Director Signature"
                      className="my-1 h-24 w-auto object-contain"
                    />
                  ) : (
                    <div className="h-20" />
                  )}
                  <div className="font-bold">
                    {company.representativeNameEn} – {company.representativeTitleEn}
                  </div>
                </div>
              </div>

              {/* Official Forest Green Footer */}
              <div className="mt-auto pt-4">
                <div className="bg-[#1c6a34] py-2 text-center text-xs font-bold text-white">
                  Thank you for partnership with Viet Argo – www.vietargo.com
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* DOMESTIC BUNDLE — Low-Ink Monochrome 3-Part Print View */
          <div className="space-y-6 p-7 font-serif text-[12px] leading-relaxed text-black print:p-0">
            {/* Part 1: Hợp đồng Nguyên tắc */}
            <div className="print:break-after-page">
              <div className="text-center font-bold">
                <div>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div className="underline">Độc lập – Tự do – Hạnh phúc</div>
              </div>
              <h1 className="mt-4 text-center text-base font-bold uppercase">
                {doc.domesticCategory === "SERVICE_BUY"
                  ? "HỢP ĐỒNG NGUYÊN TẮC CUNG CẤP DỊCH VỤ"
                  : "HỢP ĐỒNG NGUYÊN TẮC MUA BÁN HÀNG HÓA"}
              </h1>
              <div className="text-center italic">Số: {doc.docNumber}</div>
              <p className="mt-3 italic">
                Hôm nay, {vnDate}, tại {company.addressVn}, chúng tôi gồm có:
              </p>

              <div className="mt-3 space-y-2">
                <div>
                  <div className="font-bold uppercase">BÊN A (BÊN BÁN): {seller.name}</div>
                  <div>Địa chỉ: {seller.address}</div>
                  {seller.taxId && <div>MST / ĐKKD: {seller.taxId}</div>}
                  <div>
                    Đại diện: <strong>{seller.repName}</strong> – Chức vụ: {seller.repTitle} | ĐT: {seller.phone}
                  </div>
                </div>
                <div>
                  <div className="font-bold uppercase">BÊN B (BÊN MUA): {buyer.name}</div>
                  <div>Địa chỉ: {buyer.address}</div>
                  {buyer.taxId && <div>MST / ĐKKD: {buyer.taxId}</div>}
                  <div>
                    Đại diện: <strong>{buyer.repName}</strong> – Chức vụ: {buyer.repTitle} | ĐT: {buyer.phone}
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 text-justify">
                <p>
                  <strong>ĐIỀU 1:</strong> Hai bên thỏa thuận ký kết Hợp đồng nguyên tắc; giá trị thanh toán xác định theo Bảng báo giá và Biên bản giao nhận hàng hóa thực tế từng đợt.
                </p>
                <p>
                  <strong>ĐIỀU 2:</strong> Bên B thanh toán chuyển khoản cho Bên A trong vòng{" "}
                  <strong>{paymentDays} ngày</strong> kể từ ngày nhận đủ hàng và hóa đơn hợp lệ.
                </p>
                <p>
                  <strong>ĐIỀU 3:</strong> Hợp đồng có hiệu lực 01 năm kể từ ngày ký, lập thành 02 bản mỗi bên giữ 01 bản.
                </p>
              </div>

              <div className="mt-6 grid grid-cols-2 text-center">
                <div>
                  <div className="font-bold">ĐẠI DIỆN BÊN A (BÊN BÁN)</div>
                  <div className="mt-14 font-bold">{seller.repName}</div>
                </div>
                <div>
                  <div className="font-bold">ĐẠI DIỆN BÊN B (BÊN MUA)</div>
                  <div className="mt-14 font-bold">{buyer.repName}</div>
                </div>
              </div>
            </div>

            {/* Part 2: Bảng Báo giá */}
            <div className="border-t border-dashed border-slate-400 pt-5 print:break-after-page print:border-0 print:pt-0">
              <h2 className="text-center text-sm font-bold uppercase">
                PHỤ LỤC 01: BẢNG BÁO GIÁ & XÁC NHẬN ĐƠN HÀNG
              </h2>
              <div className="mb-3 text-center text-xs italic">
                (Đính kèm HĐ số {doc.docNumber} – {vnDate})
              </div>
              <table className="w-full border-collapse border border-black text-xs">
                <thead>
                  <tr>
                    <th className="border border-black px-2 py-1">STT</th>
                    <th className="border border-black px-2 py-1 text-left">Hàng hóa / Dịch vụ</th>
                    <th className="border border-black px-2 py-1">ĐVT</th>
                    <th className="border border-black px-2 py-1 text-right">SL</th>
                    <th className="border border-black px-2 py-1 text-right">Đơn giá (VNĐ)</th>
                    <th className="border border-black px-2 py-1 text-right">Thành tiền (VNĐ)</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.lines.map((l, idx) => (
                    <tr key={l.id || idx}>
                      <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                      <td className="border border-black px-2 py-1">{l.itemName}</td>
                      <td className="border border-black px-2 py-1 text-center">{l.unitLabel}</td>
                      <td className="border border-black px-2 py-1 text-right">
                        {Number(l.quantity).toLocaleString("vi-VN")}
                      </td>
                      <td className="border border-black px-2 py-1 text-right">
                        {Math.round(Number(l.unitPrice)).toLocaleString("vi-VN")}
                      </td>
                      <td className="border border-black px-2 py-1 text-right">
                        {Math.round(Number(l.lineTotal)).toLocaleString("vi-VN")}
                      </td>
                    </tr>
                  ))}
                  {taxNum > 0 && (
                    <>
                      <tr>
                        <td colSpan={5} className="border border-black px-2 py-1 text-right font-bold">
                          Cộng chưa thuế
                        </td>
                        <td className="border border-black px-2 py-1 text-right font-bold">
                          {Math.round(subtotalNum).toLocaleString("vi-VN")}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={5} className="border border-black px-2 py-1 text-right font-bold">
                          Thuế GTGT {doc.taxMode === "PERCENT" ? `(${Number(doc.taxValue)}%)` : "(Cố định)"}
                        </td>
                        <td className="border border-black px-2 py-1 text-right font-bold">
                          {Math.round(taxNum).toLocaleString("vi-VN")}
                        </td>
                      </tr>
                    </>
                  )}
                  <tr>
                    <td colSpan={5} className="border border-black px-2 py-1 text-right font-bold">
                      TỔNG CỘNG THANH TOÁN (VNĐ)
                    </td>
                    <td className="border border-black px-2 py-1 text-right font-bold">
                      {Math.round(totalNum).toLocaleString("vi-VN")}
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="mt-2 font-bold italic">
                Bằng chữ: {vndToVietnameseWords(totalNum)}
              </div>
              <div className="mt-6 grid grid-cols-2 text-center">
                <div>
                  <div className="font-bold">ĐẠI DIỆN BÊN BÁN</div>
                  <div className="mt-14 font-bold">{seller.repName}</div>
                </div>
                <div>
                  <div className="font-bold">ĐẠI DIỆN BÊN MUA</div>
                  <div className="mt-14 font-bold">{buyer.repName}</div>
                </div>
              </div>
            </div>

            {/* Part 3: Biên bản giao nhận hàng hóa (Corrected Legal Wording) */}
            <div className="border-t border-dashed border-slate-400 pt-5 print:border-0 print:pt-0">
              <h2 className="text-center text-sm font-bold uppercase">
                BIÊN BẢN GIAO NHẬN HÀNG HÓA
              </h2>
              <div className="mb-3 text-center text-xs italic">
                (Theo Hợp đồng số {doc.docNumber} – {vnDate})
              </div>
              <p className="mb-2">
                Hôm nay, {vnDate}, đại diện Bên Bán ({seller.name}) và Bên Mua ({buyer.name}) tiến hành giao nhận hàng hóa:
              </p>
              <table className="w-full border-collapse border border-black text-xs">
                <thead>
                  <tr>
                    <th className="border border-black px-2 py-1">STT</th>
                    <th className="border border-black px-2 py-1 text-left">Tên hàng hóa</th>
                    <th className="border border-black px-2 py-1">ĐVT</th>
                    <th className="border border-black px-2 py-1 text-right">Số lượng thực giao</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.lines.map((l, idx) => (
                    <tr key={l.id || idx}>
                      <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                      <td className="border border-black px-2 py-1">{l.itemName}</td>
                      <td className="border border-black px-2 py-1 text-center">{l.unitLabel}</td>
                      <td className="border border-black px-2 py-1 text-right">
                        {Number(l.quantity).toLocaleString("vi-VN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 font-bold">
                Bên Mua ({buyer.name}) xác nhận đã nhận đủ hàng hóa do Bên Bán ({seller.name}) giao đúng chủng loại, số lượng và quy cách như bảng trên.
              </p>
              <div className="mt-6 grid grid-cols-2 text-center">
                <div>
                  <div className="font-bold">ĐẠI DIỆN BÊN BÁN</div>
                  <div className="mt-14 font-bold">{seller.repName}</div>
                </div>
                <div>
                  <div className="font-bold">ĐẠI DIỆN BÊN MUA</div>
                  <div className="mt-14 font-bold">{buyer.repName}</div>
                </div>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
