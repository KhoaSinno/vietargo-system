"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  FileSignature,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  calcLineItemsSubtotal,
  formatMoney,
  INITIAL_COMMERCIAL_FORMS,
  INITIAL_COMPANY_PROFILE,
  INITIAL_CONTRACTS,
  usdAmountToEnglishWords,
  type CommercialFormDemo,
  type CommercialFormType,
  type CompanyProfileDemo,
  type ContractRecordDemo,
  type ContractType,
  type DocStatus,
} from "@/lib/phase9-demo-data";

const KEY_COMPANY = "vietargo_phase9_company_v1";
const KEY_CONTRACTS = "vietargo_phase9_contracts_v1";
const KEY_FORMS = "vietargo_phase9_forms_v1";

const STATUS_BADGE: Record<DocStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Nháp", cls: "bg-stone-100 text-slate-700" },
  SENT: { label: "Đã gửi", cls: "bg-sky-100 text-sky-900" },
  SIGNED: { label: "Đã ký / Chốt", cls: "bg-[#eef7f1] text-[#217d3d]" },
};

const FORM_TYPE_META: Record<
  CommercialFormType,
  { labelVi: string; titleEn: string; prefix: string; badgeCls: string }
> = {
  QUOTATION: {
    labelVi: "Báo giá (QT)",
    titleEn: "QUOTATION",
    prefix: "QT",
    badgeCls: "bg-amber-100 text-amber-900",
  },
  PROFORMA_INVOICE: {
    labelVi: "HĐ Tạm tính (PI)",
    titleEn: "PROFORMA INVOICE",
    prefix: "PI",
    badgeCls: "bg-sky-100 text-sky-900",
  },
  COMMERCIAL_INVOICE: {
    labelVi: "HĐ Chính thức (CI)",
    titleEn: "COMMERCIAL INVOICE",
    prefix: "CI",
    badgeCls: "bg-[#eef7f1] text-[#217d3d]",
  },
};

function todayVN(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export function CommercialDocsDemo() {
  const [tab, setTab] = useState<"contracts" | "forms" | "company">("contracts");
  const [company, setCompany] = useState<CompanyProfileDemo>(INITIAL_COMPANY_PROFILE);
  const [contracts, setContracts] = useState<ContractRecordDemo[]>(INITIAL_CONTRACTS);
  const [forms, setForms] = useState<CommercialFormDemo[]>(INITIAL_COMMERCIAL_FORMS);
  const [formFilter, setFormFilter] = useState<"ALL" | CommercialFormType>("ALL");
  const [toast, setToast] = useState<string | null>(null);

  // Full-page A4 Print Preview state (either a contract OR a commercial form)
  const [previewContract, setPreviewContract] = useState<ContractRecordDemo | null>(null);
  const [previewForm, setPreviewForm] = useState<CommercialFormDemo | null>(null);

  // Edit modals
  const [editContract, setEditContract] = useState<ContractRecordDemo | null>(null);
  const [editForm, setEditForm] = useState<CommercialFormDemo | null>(null);

  useEffect(() => {
    try {
      const c = window.localStorage.getItem(KEY_COMPANY);
      if (c) setCompany(JSON.parse(c));
      const ctr = window.localStorage.getItem(KEY_CONTRACTS);
      if (ctr) setContracts(JSON.parse(ctr));
      const f = window.localStorage.getItem(KEY_FORMS);
      if (f) setForms(JSON.parse(f));
    } catch {
      // ignore
    }
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const saveCompany = (next: CompanyProfileDemo) => {
    setCompany(next);
    try {
      window.localStorage.setItem(KEY_COMPANY, JSON.stringify(next));
    } catch {}
    flash("Đã lưu Cấu hình Công ty & Tài khoản Ngân hàng.");
  };

  const persistContracts = (next: ContractRecordDemo[]) => {
    setContracts(next);
    try {
      window.localStorage.setItem(KEY_CONTRACTS, JSON.stringify(next));
    } catch {}
  };

  const persistForms = (next: CommercialFormDemo[]) => {
    setForms(next);
    try {
      window.localStorage.setItem(KEY_FORMS, JSON.stringify(next));
    } catch {}
  };

  const createNewContract = (type: ContractType) => {
    const seq = String(contracts.length + 1).padStart(3, "0");
    const isDom = type === "DOMESTIC";
    const draft: ContractRecordDemo = {
      id: `ctr-${Date.now()}`,
      contractNo: isDom ? `HĐMB-VA-2026/${seq}` : `SC-VA-2026/${seq}`,
      type,
      status: "DRAFT",
      date: todayVN(),
      shipmentCode: null,
      counterpartyName: isDom ? "Lò than đối tác mới" : "OVERSEAS BUYER CO., LTD",
      counterpartyAddress: isDom ? "Tỉnh Trà Vinh, Việt Nam" : "Dubai, United Arab Emirates",
      counterpartyTaxOrReg: isDom ? "MST: 2100xxxxxx" : "Reg No: ...",
      counterpartyRep: isDom ? "Ông/Bà ... (Giám đốc)" : "Mr./Ms. ... (Director)",
      currency: isDom ? "VND" : "USD",
      incoterm: isDom ? "EXW" : "FOB",
      polPort: isDom ? "Kho Trà Vinh" : "Cat Lai Port, Ho Chi Minh City, Vietnam",
      podPort: isDom ? "Cảng Cát Lái, TP.HCM" : "Jebel Ali, Dubai, UAE",
      deliveryTerms: isDom
        ? "Giao hàng tại kho Bên B theo lịch đóng container của Bên A."
        : "Within 15–20 working days after receipt of 30% T/T deposit.",
      paymentTerms: isDom
        ? "Đặt cọc 30% khi ký hợp đồng, thanh toán 70% sau khi cân thực tế lên container."
        : "30% T/T deposit in advance, 70% balance against scanned copy of B/L.",
      qualitySpec: isDom
        ? "Than đòn loại 1 xuất khẩu, độ ẩm <= 5%, tro <= 3.5%, đóng thùng 10kg có lót nilon."
        : "Grade A Hardwood Charcoal: Moisture <= 5%, Ash <= 3.5%, Fixed Carbon >= 80%.",
      vatPct: 0,
      items: [
        {
          id: `li-${Date.now()}`,
          description: isDom ? "Than đòn Đóng (Thùng 10kg)" : "Hardwood Charcoal Grade A — Carton 10kg",
          hsCode: isDom ? "" : "4402.90.90",
          unit: isDom ? "kg" : "MT",
          quantity: isDom ? 10000 : 20,
          unitPrice: isDom ? 18500 : 950,
        },
      ],
    };
    setEditContract(draft);
  };

  const saveEditedContract = () => {
    if (!editContract) return;
    const exists = contracts.some((c) => c.id === editContract.id);
    const next = exists
      ? contracts.map((c) => (c.id === editContract.id ? editContract : c))
      : [editContract, ...contracts];
    persistContracts(next);
    setEditContract(null);
    flash(`Đã lưu hợp đồng ${editContract.contractNo}.`);
  };

  const createNewForm = (formType: CommercialFormType) => {
    const meta = FORM_TYPE_META[formType];
    const seq = String(forms.length + 1).padStart(3, "0");
    const draft: CommercialFormDemo = {
      id: `form-${Date.now()}`,
      docNo: `${meta.prefix}-VA-2026-${seq}`,
      formType,
      status: "DRAFT",
      issueDate: todayVN(),
      validUntil: formType === "QUOTATION" ? "15/01/2027" : null,
      shipmentCode: null,
      buyerName: "NEW EXPORT BUYER LLC",
      buyerAddress: "Dubai, United Arab Emirates",
      buyerContact: "buyer@company.com",
      incoterm: "FOB",
      polPort: "Ho Chi Minh City (Cat Lai), Vietnam",
      podPort: "Jebel Ali, UAE",
      shippingLine: "Maersk Line",
      bookingOrBl: formType === "QUOTATION" ? "TBA" : "",
      containerInfo: "1 × 40'HC",
      etd: "",
      paymentTerms: "30% T/T deposit upon order confirmation, 70% against copy B/L.",
      notes: "Country of Origin: Vietnam.",
      items: [
        {
          id: `fi-${Date.now()}`,
          description: "Hardwood Charcoal Grade A — Carton 10kg (2,000 cartons)",
          hsCode: "4402.90.90",
          unit: "MT",
          quantity: 20,
          unitPrice: 940,
        },
      ],
    };
    setEditForm(draft);
  };

  const convertFormToNextStage = (
    source: CommercialFormDemo,
    targetType: "PROFORMA_INVOICE" | "COMMERCIAL_INVOICE",
  ) => {
    const meta = FORM_TYPE_META[targetType];
    const seq = String(forms.length + 1).padStart(3, "0");
    const converted: CommercialFormDemo = {
      ...source,
      id: `form-${Date.now()}`,
      docNo: `${meta.prefix}-VA-2026-${seq}`,
      formType: targetType,
      status: "DRAFT",
      issueDate: todayVN(),
      validUntil: null,
      items: source.items.map((it) => ({ ...it, id: `fi-${Date.now()}-${it.id}` })),
    };
    persistForms([converted, ...forms]);
    flash(`Đã chuyển từ ${source.docNo} sang ${converted.docNo}.`);
  };

  const saveEditedForm = () => {
    if (!editForm) return;
    const exists = forms.some((f) => f.id === editForm.id);
    const next = exists
      ? forms.map((f) => (f.id === editForm.id ? editForm : f))
      : [editForm, ...forms];
    persistForms(next);
    setEditForm(null);
    flash(`Đã lưu chứng từ ${editForm.docNo}.`);
  };

  // =========================================================================
  // FULL-PAGE A4 PRINT PREVIEW: CONTRACT (DOMESTIC OR EXPORT)
  // =========================================================================
  if (previewContract) {
    const c = previewContract;
    const isDom = c.type === "DOMESTIC";
    const subtotal = calcLineItemsSubtotal(c.items);
    const vat = Math.round(subtotal * ((c.vatPct || 0) / 100));
    const grandTotal = subtotal + vat;

    return (
      <div className="mx-auto max-w-4xl space-y-4 print:max-w-none">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e9e2d5] bg-white p-3.5 print:hidden">
          <button
            type="button"
            onClick={() => setPreviewContract(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-xs font-bold text-[#0d1b2a] hover:bg-stone-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại danh sách
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditContract(c);
                setPreviewContract(null);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#d6cfc2] px-3.5 py-1.5 text-xs font-bold text-slate-700"
            >
              <Pencil className="h-3.5 w-3.5" /> Chỉnh sửa
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
            >
              <Printer className="h-3.5 w-3.5" /> In / Lưu PDF A4
            </button>
          </div>
        </div>

        <article className="space-y-5 rounded-xl border border-[#e9e2d5] bg-white p-7 text-xs leading-relaxed text-[#0d1b2a] print:rounded-none print:border-0 print:p-0">
          {/* Letterhead */}
          <header className="flex items-center justify-between gap-4 border-b-2 border-[#217d3d] pb-3.5">
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo-vietargo.webp"
                alt="VietArgo Logo"
                className="h-14 w-auto shrink-0 object-contain print:h-12"
              />
              <div>
                <div className="text-xs font-extrabold uppercase text-[#217d3d]">
                  {isDom ? company.nameVi : company.nameEn}
                </div>
                <div className="text-[11px] text-slate-600">
                  {isDom ? company.addressVi : company.addressEn}
                </div>
                <div className="text-[11px] text-slate-500">
                  {isDom ? `MST: ${company.taxCode}` : `Tax Code: ${company.taxCode}`} ·{" "}
                  {company.phone} · {company.email}
                </div>
              </div>
            </div>
          </header>

          {/* Contract Title */}
          <div className="text-center">
            {isDom && (
              <div className="mb-1 text-[11px] font-bold uppercase text-slate-600">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM · Độc lập – Tự do – Hạnh phúc
              </div>
            )}
            <h1 className="text-lg font-extrabold uppercase tracking-wide text-[#0d1b2a]">
              {isDom ? "HỢP ĐỒNG MUA BÁN HÀNG HÓA" : "SALES CONTRACT"}
            </h1>
            <div className="mt-0.5 text-xs font-semibold text-slate-600">
              {isDom ? `Số: ${c.contractNo} · Ngày: ${c.date}` : `No.: ${c.contractNo} · Date: ${c.date}`}
            </div>
          </div>

          {/* Parties */}
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-[#fffbf6] p-3.5">
            <div className="space-y-0.5">
              <div className="font-extrabold uppercase text-[#217d3d]">
                {isDom ? "BÊN MUA (BÊN A)" : "THE SELLER"}
              </div>
              <div className="font-bold">{isDom ? company.nameVi : company.nameEn}</div>
              <div>{isDom ? company.addressVi : company.addressEn}</div>
              <div>
                {isDom ? `MST: ${company.taxCode}` : `Tax ID: ${company.taxCode}`}
              </div>
              <div>
                {isDom
                  ? `Đại diện: ${company.representativeVi} (${company.representativeTitleVi})`
                  : `Rep.: ${company.representativeEn} (${company.representativeTitleEn})`}
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="font-extrabold uppercase text-[#217d3d]">
                {isDom ? "BÊN BÁN (BÊN B)" : "THE BUYER"}
              </div>
              <div className="font-bold">{c.counterpartyName}</div>
              <div>{c.counterpartyAddress}</div>
              <div>{c.counterpartyTaxOrReg}</div>
              <div>
                {isDom ? `Đại diện: ${c.counterpartyRep}` : `Rep.: ${c.counterpartyRep}`}
              </div>
            </div>
          </div>

          {/* Article 1: Commodity & Price */}
          <div className="print-avoid-break">
            <h2 className="mb-1.5 font-extrabold uppercase text-[#0d1b2a]">
              {isDom
                ? "Điều 1. Tên hàng, Số lượng & Giá trị Hợp đồng"
                : `Article 1. Commodity, Quantity & Price (${c.incoterm} ${c.podPort})`}
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-[#217d3d] text-white">
                  <th className="border border-slate-300 px-2 py-1.5 text-center">#</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">
                    {isDom ? "Tên hàng hóa / Quy cách" : "Description of Goods"}
                  </th>
                  {!isDom && (
                    <th className="border border-slate-300 px-2 py-1.5 text-center">HS Code</th>
                  )}
                  <th className="border border-slate-300 px-2 py-1.5 text-right">
                    {isDom ? "SL" : "Qty"}
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">
                    {isDom ? "Đơn giá" : `Unit Price (${c.currency})`}
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">
                    {isDom ? "Thành tiền" : `Amount (${c.currency})`}
                  </th>
                </tr>
              </thead>
              <tbody>
                {c.items.map((it, idx) => (
                  <tr key={it.id}>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                      {it.description}
                    </td>
                    {!isDom && (
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                        {it.hsCode || "—"}
                      </td>
                    )}
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                      {it.quantity.toLocaleString("vi-VN")} {it.unit}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                      {formatMoney(it.unitPrice, c.currency)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold">
                      {formatMoney(it.quantity * it.unitPrice, c.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {c.vatPct > 0 && (
                  <tr>
                    <td
                      colSpan={isDom ? 4 : 5}
                      className="border border-slate-300 px-2 py-1 text-right font-semibold"
                    >
                      VAT ({c.vatPct}%)
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">
                      {formatMoney(vat, c.currency)}
                    </td>
                  </tr>
                )}
                <tr className="bg-[#eef7f1] font-extrabold">
                  <td
                    colSpan={isDom ? 4 : 5}
                    className="border border-slate-300 px-2 py-2 text-right"
                  >
                    {isDom ? "TỔNG GIÁ TRỊ HỢP ĐỒNG" : `TOTAL CONTRACT VALUE (${c.incoterm})`}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-right font-mono text-sm text-[#217d3d]">
                    {formatMoney(grandTotal, c.currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
            {!isDom && (
              <div className="mt-1.5 text-[11px] font-semibold italic text-slate-700">
                Say: {usdAmountToEnglishWords(grandTotal)}
              </div>
            )}
          </div>

          {/* Articles 2, 3, 4 */}
          <div className="space-y-2.5">
            <div>
              <div className="font-extrabold uppercase">
                {isDom ? "Điều 2. Tiêu chuẩn chất lượng & Đóng gói" : "Article 2. Quality & Packing"}
              </div>
              <p className="text-slate-700">{c.qualitySpec}</p>
            </div>
            <div>
              <div className="font-extrabold uppercase">
                {isDom ? "Điều 3. Giao nhận hàng hóa" : "Article 3. Shipment & Delivery"}
              </div>
              <p className="text-slate-700">
                {isDom ? `Tuyến: ${c.polPort} → ${c.podPort}. ` : `POL: ${c.polPort} · POD: ${c.podPort}. `}
                {c.deliveryTerms}
              </p>
            </div>
            <div>
              <div className="font-extrabold uppercase">
                {isDom ? "Điều 4. Thanh toán & Thông tin Ngân hàng" : "Article 4. Payment & Bank Details"}
              </div>
              <p className="text-slate-700">{c.paymentTerms}</p>
              <div className="mt-1.5 rounded-lg border border-slate-200 bg-stone-50 p-2.5 text-[11px]">
                {isDom ? (
                  <div>
                    <strong>Tài khoản VNĐ Bên A:</strong> {company.bankVndAccount} — {company.bankVndName} ({company.bankVndBranch})
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    <div><strong>Beneficiary:</strong> {company.bankUsdBeneficiary}</div>
                    <div><strong>Account No. (USD):</strong> <span className="font-mono">{company.bankUsdAccount}</span></div>
                    <div><strong>Bank:</strong> {company.bankUsdName} — {company.bankUsdAddress}</div>
                    <div><strong>SWIFT Code:</strong> <span className="font-mono font-bold">{company.bankUsdSwift}</span></div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Signatures */}
          <footer className="print-avoid-break grid grid-cols-2 gap-8 border-t border-slate-200 pt-6 text-center">
            <div>
              <div className="font-extrabold uppercase">
                {isDom ? "ĐẠI DIỆN BÊN A (BÊN MUA)" : "FOR AND ON BEHALF OF SELLER"}
              </div>
              <div className="text-[11px] italic text-slate-500">
                {isDom ? "(Ký, ghi rõ họ tên & đóng dấu)" : "(Authorized Signature & Stamp)"}
              </div>
              <div className="h-16" />
              <div className="font-bold">
                {isDom ? company.representativeVi : company.representativeEn}
              </div>
            </div>
            <div>
              <div className="font-extrabold uppercase">
                {isDom ? "ĐẠI DIỆN BÊN B (BÊN BÁN)" : "FOR AND ON BEHALF OF BUYER"}
              </div>
              <div className="text-[11px] italic text-slate-500">
                {isDom ? "(Ký, ghi rõ họ tên & đóng dấu)" : "(Authorized Signature & Stamp)"}
              </div>
              <div className="h-16" />
              <div className="font-bold">{c.counterpartyRep}</div>
            </div>
          </footer>
        </article>
      </div>
    );
  }

  // =========================================================================
  // FULL-PAGE A4 PRINT PREVIEW: QUOTATION / PROFORMA INVOICE / COMMERCIAL INVOICE
  // =========================================================================
  if (previewForm) {
    const f = previewForm;
    const meta = FORM_TYPE_META[f.formType];
    const totalUsd = calcLineItemsSubtotal(f.items);

    return (
      <div className="mx-auto max-w-4xl space-y-4 print:max-w-none">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e9e2d5] bg-white p-3.5 print:hidden">
          <button
            type="button"
            onClick={() => setPreviewForm(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-xs font-bold text-[#0d1b2a] hover:bg-stone-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại danh sách
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditForm(f);
                setPreviewForm(null);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#d6cfc2] px-3.5 py-1.5 text-xs font-bold text-slate-700"
            >
              <Pencil className="h-3.5 w-3.5" /> Chỉnh sửa
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
            >
              <Printer className="h-3.5 w-3.5" /> In / Lưu PDF A4
            </button>
          </div>
        </div>

        <article className="space-y-5 rounded-xl border border-[#e9e2d5] bg-white p-7 text-xs leading-relaxed text-[#0d1b2a] print:rounded-none print:border-0 print:p-0">
          <header className="flex items-center justify-between gap-4 border-b-2 border-[#217d3d] pb-3.5">
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo-vietargo.webp"
                alt="VietArgo Logo"
                className="h-14 w-auto shrink-0 object-contain print:h-12"
              />
              <div>
                <div className="text-xs font-extrabold uppercase text-[#217d3d]">
                  {company.nameEn}
                </div>
                <div className="text-[11px] text-slate-600">{company.addressEn}</div>
                <div className="text-[11px] text-slate-500">
                  Tax ID: {company.taxCode} · Tel: {company.phone} · {company.email}
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-lg font-extrabold tracking-wide text-[#0d1b2a]">
                {meta.titleEn}
              </div>
              <div className="font-mono text-xs font-bold text-[#217d3d]">{f.docNo}</div>
              <div className="text-[11px] text-slate-600">Date: {f.issueDate}</div>
              {f.validUntil && (
                <div className="text-[11px] font-semibold text-amber-800">
                  Valid Until: {f.validUntil}
                </div>
              )}
            </div>
          </header>

          {/* Buyer & Shipping Info */}
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-[#fffbf6] p-3.5">
            <div className="space-y-0.5">
              <div className="text-[11px] font-extrabold uppercase text-[#217d3d]">
                CONSIGNEE / BUYER
              </div>
              <div className="font-bold">{f.buyerName}</div>
              <div>{f.buyerAddress}</div>
              <div className="text-slate-600">{f.buyerContact}</div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] font-extrabold uppercase text-[#217d3d]">
                SHIPMENT DETAILS
              </div>
              <div><strong>Trade Term:</strong> {f.incoterm}</div>
              <div><strong>POL → POD:</strong> {f.polPort} → {f.podPort}</div>
              <div><strong>Container:</strong> {f.containerInfo}</div>
              {f.bookingOrBl && (
                <div><strong>Booking / B/L:</strong> <span className="font-mono">{f.bookingOrBl}</span></div>
              )}
              {f.etd && <div><strong>ETD:</strong> {f.etd} ({f.shippingLine})</div>}
            </div>
          </div>

          {/* Line Items */}
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-[#217d3d] text-white">
                <th className="border border-slate-300 px-2 py-2 text-center">#</th>
                <th className="border border-slate-300 px-2 py-2 text-left">Description of Goods</th>
                <th className="border border-slate-300 px-2 py-2 text-center">HS Code</th>
                <th className="border border-slate-300 px-2 py-2 text-right">Quantity</th>
                <th className="border border-slate-300 px-2 py-2 text-right">Unit Price (USD)</th>
                <th className="border border-slate-300 px-2 py-2 text-right">Amount (USD)</th>
              </tr>
            </thead>
            <tbody>
              {f.items.map((it, idx) => (
                <tr key={it.id}>
                  <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold">{it.description}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                    {it.hsCode || "—"}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                    {it.quantity.toLocaleString("en-US")} {it.unit}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                    {formatMoney(it.unitPrice, "USD")}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold">
                    {formatMoney(it.quantity * it.unitPrice, "USD")}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#eef7f1] font-extrabold">
                <td colSpan={5} className="border border-slate-300 px-2 py-2 text-right">
                  TOTAL AMOUNT ({f.incoterm} {f.podPort})
                </td>
                <td className="border border-slate-300 px-2 py-2 text-right font-mono text-sm text-[#217d3d]">
                  {formatMoney(totalUsd, "USD")}
                </td>
              </tr>
            </tfoot>
          </table>

          <div className="text-[11px] font-semibold italic text-slate-700">
            Say: {usdAmountToEnglishWords(totalUsd)}
          </div>

          {/* Payment + Bank Box */}
          <div className="print-avoid-break grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-3 text-[11px]">
              <div className="mb-1 font-extrabold uppercase text-[#217d3d]">
                Payment Terms &amp; Notes
              </div>
              <p className="text-slate-700">{f.paymentTerms}</p>
              {f.notes && <p className="mt-1.5 text-slate-500">{f.notes}</p>}
            </div>
            <div className="rounded-lg border border-slate-200 bg-stone-50 p-3 text-[11px]">
              <div className="mb-1 font-extrabold uppercase text-[#217d3d]">
                Beneficiary Bank Details (USD)
              </div>
              <div><strong>Beneficiary:</strong> {company.bankUsdBeneficiary}</div>
              <div><strong>Account No.:</strong> <span className="font-mono font-bold">{company.bankUsdAccount}</span></div>
              <div><strong>Bank:</strong> {company.bankUsdName}</div>
              <div><strong>SWIFT Code:</strong> <span className="font-mono font-bold">{company.bankUsdSwift}</span></div>
            </div>
          </div>

          {/* Signature */}
          <footer className="print-avoid-break flex justify-end pt-4 text-center">
            <div className="w-64">
              <div className="font-extrabold uppercase text-[#0d1b2a]">
                {company.nameEn}
              </div>
              <div className="text-[11px] italic text-slate-500">
                Authorized Signature &amp; Stamp
              </div>
              <div className="h-16" />
              <div className="font-bold">
                {company.representativeEn} · {company.representativeTitleEn}
              </div>
            </div>
          </footer>
        </article>
      </div>
    );
  }

  // =========================================================================
  // MAIN WORKSPACE VIEW (3 TABS)
  // =========================================================================
  const visibleForms = forms.filter(
    (f) => formFilter === "ALL" || f.formType === formFilter,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
              Hợp đồng &amp; Hóa đơn
            </h1>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              Bản Demo · Phase 9
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Soạn Hợp đồng Nội địa / Xuất khẩu, lập Báo giá · Hóa đơn Tạm tính (PI) · Hóa đơn Chính thức (CI) và xuất PDF A4.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            saveCompany(INITIAL_COMPANY_PROFILE);
            persistContracts(INITIAL_CONTRACTS);
            persistForms(INITIAL_COMMERCIAL_FORMS);
            flash("Đã khôi phục toàn bộ dữ liệu demo mặc định.");
          }}
          className="inline-flex items-center gap-1 rounded-full border border-[#d6cfc2] bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-stone-50"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Khôi phục mẫu
        </button>
      </div>

      {toast && (
        <div className="rounded-lg border border-[#cbe3d4] bg-[#eef7f1] px-4 py-2.5 text-xs font-bold text-[#1f5c3a]">
          {toast}
        </div>
      )}

      {/* 3 Main Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["contracts", `Soạn Hợp đồng (${contracts.length})`, FileSignature],
            ["forms", `Báo giá · PI · CI (${forms.length})`, ReceiptText],
            ["company", "Cấu hình Công ty & Ngân hàng", Building2],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === id
                ? "bg-[#217d3d] text-white"
                : "border border-[#d6cfc2] bg-white text-[#0d1b2a] hover:bg-stone-50"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: CONTRACTS */}
      {tab === "contracts" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-600">
              Hợp đồng mua bán nội địa (Lò than / NCC) và Hợp đồng xuất khẩu (Sales Contract).
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => createNewContract("DOMESTIC")}
                className="inline-flex items-center gap-1 rounded-full border border-[#0d1b2a] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0d1b2a] hover:bg-stone-50"
              >
                <Plus className="h-3.5 w-3.5" /> HĐ Nội địa (VNĐ)
              </button>
              <button
                type="button"
                onClick={() => createNewContract("EXPORT")}
                className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
              >
                <Plus className="h-3.5 w-3.5" /> HĐ Xuất khẩu (USD)
              </button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {contracts.map((c) => {
              const total =
                calcLineItemsSubtotal(c.items) * (1 + (c.vatPct || 0) / 100);
              const badge = STATUS_BADGE[c.status];
              return (
                <div
                  key={c.id}
                  className="flex flex-col justify-between space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-4 text-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              c.type === "EXPORT"
                                ? "bg-[#eef7f1] text-[#217d3d]"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {c.type === "EXPORT" ? "HĐ Xuất khẩu" : "HĐ Nội địa"}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-sm font-extrabold text-[#0d1b2a]">
                          {c.contractNo}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-sm font-extrabold text-[#217d3d]">
                          {formatMoney(total, c.currency)}
                        </div>
                        <div className="text-[11px] text-slate-500">{c.date}</div>
                      </div>
                    </div>

                    <div className="font-bold text-slate-800">{c.counterpartyName}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.incoterm} · {c.polPort} → {c.podPort}
                      {c.shipmentCode ? ` · Lô: ${c.shipmentCode}` : ""}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditContract(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 font-bold text-slate-700 hover:bg-stone-50"
                      >
                        <Pencil className="h-3 w-3" /> Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          persistContracts(contracts.filter((x) => x.id !== c.id))
                        }
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                        title="Xóa hợp đồng"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewContract(c)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0d1b2a] px-3.5 py-1.5 font-bold text-white hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" /> Xem &amp; In PDF A4
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: QUOTATION / PROFORMA INVOICE / COMMERCIAL INVOICE */}
      {tab === "forms" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["ALL", "Tất cả"],
                  ["QUOTATION", "Báo giá (QT)"],
                  ["PROFORMA_INVOICE", "HĐ Tạm tính (PI)"],
                  ["COMMERCIAL_INVOICE", "HĐ Chính thức (CI)"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFormFilter(id)}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    formFilter === id
                      ? "bg-[#0d1b2a] text-white"
                      : "border border-[#e9e2d5] bg-white text-slate-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => createNewForm("QUOTATION")}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Plus className="h-3.5 w-3.5" /> Báo giá
              </button>
              <button
                type="button"
                onClick={() => createNewForm("PROFORMA_INVOICE")}
                className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
              >
                <Plus className="h-3.5 w-3.5" /> HĐ Tạm tính (PI)
              </button>
              <button
                type="button"
                onClick={() => createNewForm("COMMERCIAL_INVOICE")}
                className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
              >
                <Plus className="h-3.5 w-3.5" /> HĐ Chính thức (CI)
              </button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {visibleForms.map((f) => {
              const meta = FORM_TYPE_META[f.formType];
              const badge = STATUS_BADGE[f.status];
              const total = calcLineItemsSubtotal(f.items);
              return (
                <div
                  key={f.id}
                  className="flex flex-col justify-between space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-4 text-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeCls}`}
                          >
                            {meta.labelVi}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-sm font-extrabold text-[#0d1b2a]">
                          {f.docNo}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-sm font-extrabold text-[#217d3d]">
                          {formatMoney(total, "USD")}
                        </div>
                        <div className="text-[11px] text-slate-500">{f.issueDate}</div>
                      </div>
                    </div>

                    <div className="font-bold text-slate-800">{f.buyerName}</div>
                    <div className="text-[11px] text-slate-500">
                      {f.incoterm} · {f.containerInfo} · {f.polPort} → {f.podPort}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditForm(f)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 font-bold text-slate-700 hover:bg-stone-50"
                      >
                        <Pencil className="h-3 w-3" /> Sửa
                      </button>
                      {f.formType === "QUOTATION" && (
                        <button
                          type="button"
                          onClick={() => convertFormToNextStage(f, "PROFORMA_INVOICE")}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 font-bold text-sky-900 hover:bg-sky-100"
                        >
                          Chuyển PI <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                      {f.formType === "PROFORMA_INVOICE" && (
                        <button
                          type="button"
                          onClick={() => convertFormToNextStage(f, "COMMERCIAL_INVOICE")}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#cbe3d4] bg-[#eef7f1] px-2.5 py-1.5 font-bold text-[#1f5c3a] hover:bg-[#217d3d] hover:text-white"
                        >
                          Chuyển CI <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => persistForms(forms.filter((x) => x.id !== f.id))}
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                        title="Xóa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewForm(f)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0d1b2a] px-3.5 py-1.5 font-bold text-white hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" /> Xem &amp; In PDF A4
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: COMPANY & BANK PROFILE */}
      {tab === "company" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCompany(company);
          }}
          className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5 text-xs"
        >
          <div className="text-sm font-extrabold text-[#0d1b2a]">
            Thông tin Pháp lý &amp; Tài khoản Ngân hàng VietArgo (tự động điền vào mọi PDF)
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-600">Tên công ty (Tiếng Việt)</label>
              <input
                type="text"
                value={company.nameVi}
                onChange={(e) => setCompany({ ...company, nameVi: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">Company Name (English)</label>
              <input
                type="text"
                value={company.nameEn}
                onChange={(e) => setCompany({ ...company, nameEn: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">Địa chỉ (Tiếng Việt)</label>
              <input
                type="text"
                value={company.addressVi}
                onChange={(e) => setCompany({ ...company, addressVi: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">Address (English)</label>
              <input
                type="text"
                value={company.addressEn}
                onChange={(e) => setCompany({ ...company, addressEn: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">Mã số thuế (Tax ID)</label>
              <input
                type="text"
                value={company.taxCode}
                onChange={(e) => setCompany({ ...company, taxCode: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">Người đại diện ký (VN / EN)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={company.representativeVi}
                  onChange={(e) => setCompany({ ...company, representativeVi: e.target.value })}
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={company.representativeEn}
                  onChange={(e) => setCompany({ ...company, representativeEn: e.target.value })}
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-3 border-t border-[#e9e2d5] pt-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-600">Tài khoản VNĐ (HĐ Nội địa)</label>
              <input
                type="text"
                value={company.bankVndAccount}
                onChange={(e) => setCompany({ ...company, bankVndAccount: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 font-mono text-sm"
              />
              <input
                type="text"
                value={company.bankVndName}
                onChange={(e) => setCompany({ ...company, bankVndName: e.target.value })}
                className="mt-2 w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">USD Bank Account &amp; SWIFT (PI / CI / XK)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={company.bankUsdAccount}
                  onChange={(e) => setCompany({ ...company, bankUsdAccount: e.target.value })}
                  placeholder="Account No."
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-2 font-mono text-sm"
                />
                <input
                  type="text"
                  value={company.bankUsdSwift}
                  onChange={(e) => setCompany({ ...company, bankUsdSwift: e.target.value })}
                  placeholder="SWIFT Code"
                  className="rounded-lg border border-[#d6cfc2] px-2.5 py-2 font-mono text-sm uppercase"
                />
              </div>
              <input
                type="text"
                value={company.bankUsdName}
                onChange={(e) => setCompany({ ...company, bankUsdName: e.target.value })}
                className="mt-2 w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white hover:bg-[#1a6531]"
          >
            <Save className="h-4 w-4" /> Lưu Cấu hình Công ty
          </button>
        </form>
      )}

      {/* EDIT CONTRACT MODAL */}
      <Modal
        open={Boolean(editContract)}
        onClose={() => setEditContract(null)}
        title={editContract?.type === "EXPORT" ? "Soạn Hợp đồng Xuất khẩu" : "Soạn Hợp đồng Nội địa"}
        maxWidthClass="max-w-2xl"
      >
        {editContract && (
          <div className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-bold text-slate-600">Số hợp đồng</label>
                <input
                  type="text"
                  value={editContract.contractNo}
                  onChange={(e) => setEditContract({ ...editContract, contractNo: e.target.value })}
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">Ngày ký (dd/mm/yyyy)</label>
                <input
                  type="text"
                  value={editContract.date}
                  onChange={(e) => setEditContract({ ...editContract, date: e.target.value })}
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">Trạng thái</label>
                <select
                  value={editContract.status}
                  onChange={(e) => setEditContract({ ...editContract, status: e.target.value as DocStatus })}
                  className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="DRAFT">Nháp</option>
                  <option value="SENT">Đã gửi</option>
                  <option value="SIGNED">Đã ký</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-bold text-slate-600">Tên đối tác (Bên B / Buyer)</label>
                <input
                  type="text"
                  value={editContract.counterpartyName}
                  onChange={(e) => setEditContract({ ...editContract, counterpartyName: e.target.value })}
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">Người đại diện đối tác</label>
                <input
                  type="text"
                  value={editContract.counterpartyRep}
                  onChange={(e) => setEditContract({ ...editContract, counterpartyRep: e.target.value })}
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-600">Tiêu chuẩn chất lượng &amp; Quy cách</label>
              <textarea
                rows={2}
                value={editContract.qualitySpec}
                onChange={(e) => setEditContract({ ...editContract, qualitySpec: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-600">Điều khoản thanh toán</label>
              <textarea
                rows={2}
                value={editContract.paymentTerms}
                onChange={(e) => setEditContract({ ...editContract, paymentTerms: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
              <button
                type="button"
                onClick={() => setEditContract(null)}
                className="rounded-full border border-[#d6cfc2] px-4 py-2 font-bold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={saveEditedContract}
                className="rounded-full bg-[#217d3d] px-5 py-2 font-bold text-white hover:bg-[#1a6531]"
              >
                Lưu Hợp đồng
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* EDIT COMMERCIAL FORM MODAL */}
      <Modal
        open={Boolean(editForm)}
        onClose={() => setEditForm(null)}
        title={editForm ? `Soạn ${FORM_TYPE_META[editForm.formType].labelVi}` : ""}
        maxWidthClass="max-w-2xl"
      >
        {editForm && (
          <div className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-bold text-slate-600">Số chứng từ</label>
                <input
                  type="text"
                  value={editForm.docNo}
                  onChange={(e) => setEditForm({ ...editForm, docNo: e.target.value })}
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">Điều kiện</label>
                <select
                  value={editForm.incoterm}
                  onChange={(e) => setEditForm({ ...editForm, incoterm: e.target.value as "FOB" | "CFR" | "CIF" })}
                  className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="FOB">FOB</option>
                  <option value="CFR">CFR</option>
                  <option value="CIF">CIF</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">Ngày lập</label>
                <input
                  type="text"
                  value={editForm.issueDate}
                  onChange={(e) => setEditForm({ ...editForm, issueDate: e.target.value })}
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-bold text-slate-600">Tên khách hàng (Buyer)</label>
                <input
                  type="text"
                  value={editForm.buyerName}
                  onChange={(e) => setEditForm({ ...editForm, buyerName: e.target.value })}
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-600">Container / B/L</label>
                <input
                  type="text"
                  value={editForm.containerInfo}
                  onChange={(e) => setEditForm({ ...editForm, containerInfo: e.target.value })}
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-600">Điều khoản thanh toán</label>
              <textarea
                rows={2}
                value={editForm.paymentTerms}
                onChange={(e) => setEditForm({ ...editForm, paymentTerms: e.target.value })}
                className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
              <button
                type="button"
                onClick={() => setEditForm(null)}
                className="rounded-full border border-[#d6cfc2] px-4 py-2 font-bold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={saveEditedForm}
                className="rounded-full bg-[#217d3d] px-5 py-2 font-bold text-white hover:bg-[#1a6531]"
              >
                Lưu chứng từ
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
