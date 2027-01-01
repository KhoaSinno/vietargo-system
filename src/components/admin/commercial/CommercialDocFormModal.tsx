"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  EXPORT_INCOTERM_GROUPS,
  getIncotermGroupId,
  resolveIncotermsLogistics,
} from "@/lib/commercial/incoterms";
import { calculateCommercialTotals } from "@/lib/commercial/deposit-calculator";
import {
  formatUsdAmount,
  usdToEnglishWords,
  vndToVietnameseWords,
} from "@/lib/commercial/number-to-words";
import type { RequiredDocItem } from "@/lib/commercial/schemas";
import type { BankAccountRow } from "../BankAccountsManager";
import type { CommercialDocDto } from "../CommercialPrintModal";
import type { CustomerRow } from "../CustomersTab";

export interface LineFormRow {
  itemName: string;
  specification: string;
  unitLabel: string;
  quantity: string;
  unitPrice: string;
}

const EXPORT_TYPE_LABELS: Record<string, string> = {
  PRICE_QUOTATION: "Báo giá",
  PROFORMA_INVOICE: "PI",
  COMMERCIAL_INVOICE: "CI",
  SALES_CONTRACT: "Hợp đồng XK (SC)",
};

export interface CommercialDocFormModalProps {
  editorOpen: boolean;
  setEditorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  editingId: string | null;
  savingDoc: boolean;
  editorError: string | null;
  handleSaveDoc: (e: React.FormEvent) => void | Promise<void>;
  scope: "EXPORT" | "DOMESTIC";
  docType: CommercialDocDto["docType"];
  domesticCategory: "SERVICE_BUY" | "GOODS_BUY" | "GOODS_SELL";
  setDomesticCategory: React.Dispatch<
    React.SetStateAction<"SERVICE_BUY" | "GOODS_BUY" | "GOODS_SELL">
  >;
  setVietArgoSide: React.Dispatch<React.SetStateAction<"SELLER" | "BUYER">>;
  docNumber: string;
  setDocNumber: React.Dispatch<React.SetStateAction<string>>;
  issueDate: string;
  setIssueDate: React.Dispatch<React.SetStateAction<string>>;
  customerId: string;
  setCustomerId: React.Dispatch<React.SetStateAction<string>>;
  customers: CustomerRow[];
  applyCustomer: (c: CustomerRow) => void;
  setQuickCustomerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  cpName: string;
  setCpName: React.Dispatch<React.SetStateAction<string>>;
  cpAddress: string;
  setCpAddress: React.Dispatch<React.SetStateAction<string>>;
  cpRep: string;
  setCpRep: React.Dispatch<React.SetStateAction<string>>;
  cpPhone: string;
  setCpPhone: React.Dispatch<React.SetStateAction<string>>;
  cpTax: string;
  setCpTax: React.Dispatch<React.SetStateAction<string>>;
  incoterm: string;
  setIncoterm: React.Dispatch<React.SetStateAction<string>>;
  portOfLoading: string;
  setPortOfLoading: React.Dispatch<React.SetStateAction<string>>;
  portOfDischarge: string;
  setPortOfDischarge: React.Dispatch<React.SetStateAction<string>>;
  placeOfDelivery: string;
  setPlaceOfDelivery: React.Dispatch<React.SetStateAction<string>>;
  vesselVoyageFlag: string;
  setVesselVoyageFlag: React.Dispatch<React.SetStateAction<string>>;
  goodsDescription: string;
  setGoodsDescription: React.Dispatch<React.SetStateAction<string>>;
  notifyParty: string;
  setNotifyParty: React.Dispatch<React.SetStateAction<string>>;
  paymentMethod: "TT" | "LC" | "DOMESTIC_TRANSFER";
  setPaymentMethod: React.Dispatch<
    React.SetStateAction<"TT" | "LC" | "DOMESTIC_TRANSFER">
  >;
  paymentDays: string;
  setPaymentDays: React.Dispatch<React.SetStateAction<string>>;
  requiredDocs: RequiredDocItem[];
  setRequiredDocs: React.Dispatch<React.SetStateAction<RequiredDocItem[]>>;
  newReqDocLabel: string;
  setNewReqDocLabel: React.Dispatch<React.SetStateAction<string>>;
  currency: "USD" | "VND";
  taxMode: "PERCENT" | "FIXED_AMOUNT";
  setTaxMode: React.Dispatch<React.SetStateAction<"PERCENT" | "FIXED_AMOUNT">>;
  taxValue: string;
  setTaxValue: React.Dispatch<React.SetStateAction<string>>;
  depositMode: "PERCENT" | "FIXED_AMOUNT";
  setDepositMode: React.Dispatch<
    React.SetStateAction<"PERCENT" | "FIXED_AMOUNT">
  >;
  depositRateOrFixed: string;
  setDepositRateOrFixed: React.Dispatch<React.SetStateAction<string>>;
  overrideDepositActual: boolean;
  setOverrideDepositActual: React.Dispatch<React.SetStateAction<boolean>>;
  depositActualReceived: string;
  setDepositActualReceived: React.Dispatch<React.SetStateAction<string>>;
  showSampleStamp: boolean;
  setShowSampleStamp: React.Dispatch<React.SetStateAction<boolean>>;
  bankAccountId: string;
  setBankAccountId: React.Dispatch<React.SetStateAction<string>>;
  banks: BankAccountRow[];
  lines: LineFormRow[];
  setLines: React.Dispatch<React.SetStateAction<LineFormRow[]>>;
  shipments: {
    id: string;
    code: string;
    buyerName: string;
    containerCount: number;
    containerType: string;
  }[];
  shipmentId: string;
  setShipmentId: React.Dispatch<React.SetStateAction<string>>;
  pullingCont: boolean;
  handlePullFromCont: (targetShipmentId: string) => Promise<void>;
  setInheritedDepositExpected: React.Dispatch<React.SetStateAction<string>>;
  liveLogistics: ReturnType<typeof resolveIncotermsLogistics>;
  liveTotals: ReturnType<typeof calculateCommercialTotals>;
}

export function CommercialDocFormModal({
  editorOpen,
  setEditorOpen,
  editingId,
  savingDoc,
  editorError,
  handleSaveDoc,
  scope,
  docType,
  domesticCategory,
  setDomesticCategory,
  setVietArgoSide,
  docNumber,
  setDocNumber,
  issueDate,
  setIssueDate,
  customerId,
  setCustomerId,
  customers,
  applyCustomer,
  setQuickCustomerOpen,
  cpName,
  setCpName,
  cpAddress,
  setCpAddress,
  cpRep,
  setCpRep,
  cpPhone,
  setCpPhone,
  cpTax,
  setCpTax,
  incoterm,
  setIncoterm,
  portOfLoading,
  setPortOfLoading,
  portOfDischarge,
  setPortOfDischarge,
  placeOfDelivery,
  setPlaceOfDelivery,
  vesselVoyageFlag,
  setVesselVoyageFlag,
  goodsDescription,
  setGoodsDescription,
  notifyParty,
  setNotifyParty,
  paymentMethod,
  setPaymentMethod,
  paymentDays,
  setPaymentDays,
  requiredDocs,
  setRequiredDocs,
  newReqDocLabel,
  setNewReqDocLabel,
  currency,
  taxMode,
  setTaxMode,
  taxValue,
  setTaxValue,
  depositMode,
  setDepositMode,
  depositRateOrFixed,
  setDepositRateOrFixed,
  overrideDepositActual,
  setOverrideDepositActual,
  depositActualReceived,
  setDepositActualReceived,
  showSampleStamp,
  setShowSampleStamp,
  bankAccountId,
  setBankAccountId,
  banks,
  lines,
  setLines,
  shipments,
  shipmentId,
  setShipmentId,
  pullingCont,
  handlePullFromCont,
  setInheritedDepositExpected,
  liveLogistics,
  liveTotals,
}: CommercialDocFormModalProps) {
  return (
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={
          editingId
            ? `Chỉnh sửa ${docNumber}`
            : scope === "EXPORT"
              ? `Lập mới ${EXPORT_TYPE_LABELS[docType]}`
              : "Lập mới Bộ Hợp đồng Nội địa (TN)"
        }
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSaveDoc} className="space-y-4">
          {editorError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {editorError}
            </div>
          )}

          {/* Top Row: Doc Number, Date, Scope-specific selectors */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số chứng từ (để trống tự cấp số)
              </label>
              <input
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                placeholder={
                  scope === "EXPORT"
                    ? "VD: VIAG001/2026"
                    : "VD: TN-HH-B-001/2026"
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ngày lập
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            {scope === "DOMESTIC" ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nhóm Nội địa (TN)
                </label>
                <select
                  value={domesticCategory}
                  onChange={(e) => {
                    const cat = e.target.value as
                      | "SERVICE_BUY"
                      | "GOODS_BUY"
                      | "GOODS_SELL";
                    setDomesticCategory(cat);
                    const side = cat === "GOODS_SELL" ? "SELLER" : "BUYER";
                    setVietArgoSide(side);
                    setPaymentDays(side === "SELLER" ? "30" : "180");
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="GOODS_SELL">
                    Hàng hóa (Bán — VietArgo Bên A)
                  </option>
                  <option value="GOODS_BUY">
                    Hàng hóa (Mua — VietArgo Bên B)
                  </option>
                  <option value="SERVICE_BUY">
                    Dịch vụ (Mua — VietArgo Bên B)
                  </option>
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Phương thức thanh toán
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as "TT" | "LC")
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="TT">T/T (Chuyển khoản ngân hàng)</option>
                  <option value="LC">L/C (Tín dụng thư)</option>
                </select>
              </div>
            )}
          </div>

          {scope === "EXPORT" && paymentMethod === "LC" && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Lưu ý L/C:</strong> Chứng từ thanh toán L/C bắt buộc khớp
              tuyệt đối từng ký tự, ngày hết hạn L/C và tên cảng theo thư tín
              dụng của ngân hàng.
            </div>
          )}

          {/* Counterparty Picker + Inline Quick-Create */}
          <div className="rounded-xl border border-[#e9e2d5] bg-[#fffdf9] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#217d3d]">
                {scope === "EXPORT"
                  ? "CONSIGNEE / IMPORTER (Khách hàng)"
                  : "Thông tin Đối tác Nội địa"}
              </span>
              <button
                type="button"
                onClick={() => setQuickCustomerOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#217d3d] bg-[#eef7f1] px-2.5 py-1 text-[11px] font-semibold text-[#217d3d] hover:bg-[#dcf0e3]"
              >
                <Plus className="h-3 w-3" />
                Thêm nhanh Khách hàng
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <select
                  value={customerId}
                  onChange={(e) => {
                    const found = customers.find(
                      (c) => c.id === e.target.value,
                    );
                    if (found) applyCustomer(found);
                    else setCustomerId("");
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">
                    -- Chọn từ Danh mục Khách hàng (hoặc nhập tay bên dưới) --
                  </option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} {c.country ? `(${c.country})` : ""} —{" "}
                      {c.representativeName}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={cpName}
                onChange={(e) => setCpName(e.target.value)}
                required
                placeholder="Tên công ty *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                value={cpRep}
                onChange={(e) => setCpRep(e.target.value)}
                placeholder="Người đại diện *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                value={cpAddress}
                onChange={(e) => setCpAddress(e.target.value)}
                placeholder="Địa chỉ *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:col-span-2"
              />
              <input
                value={cpPhone}
                onChange={(e) => setCpPhone(e.target.value)}
                placeholder="Số điện thoại *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                value={cpTax}
                onChange={(e) => setCpTax(e.target.value)}
                placeholder="MST / ABN / IEC (ẩn nếu trống)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* Export Incoterms 2020 Logistics Section */}
          {scope === "EXPORT" ? (
            <div className="space-y-2.5 rounded-xl border border-[#e9e2d5] bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0d1b2a]">
                  Incoterms 2020 & Cảng / Nơi giao hàng
                </span>
                <span className="rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#217d3d]">
                  Dòng tổng: {liveLogistics.totalRowLabel}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <select
                    value={getIncotermGroupId(incoterm)}
                    onChange={(e) => {
                      const grp = EXPORT_INCOTERM_GROUPS.find(
                        (g) => g.id === e.target.value,
                      );
                      if (grp) setIncoterm(grp.defaultCode);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    {EXPORT_INCOTERM_GROUPS.map((grp) => (
                      <option key={grp.id} value={grp.id}>
                        {grp.labelVi}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const activeGrp = EXPORT_INCOTERM_GROUPS.find(
                      (g) => g.id === getIncotermGroupId(incoterm),
                    );
                    if (!activeGrp?.variants) return null;
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-slate-500">
                          Nhãn in trên chứng từ:
                        </span>
                        {activeGrp.variants.map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setIncoterm(v)}
                            className={`rounded-md border px-2 py-0.5 font-bold ${
                              incoterm === v
                                ? "border-[#217d3d] bg-[#eef7f1] text-[#217d3d]"
                                : "border-slate-200 bg-white text-slate-600"
                            }`}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Port of Loading{" "}
                    {liveLogistics.rule.requiresPol && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <input
                    value={portOfLoading}
                    onChange={(e) => setPortOfLoading(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Port of Discharge{" "}
                    {liveLogistics.rule.requiresPod && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <input
                    value={portOfDischarge}
                    onChange={(e) => setPortOfDischarge(e.target.value)}
                    placeholder="TBA"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Place of Delivery{" "}
                    {liveLogistics.rule.requiresPlaceOfDelivery && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <input
                    value={placeOfDelivery}
                    onChange={(e) => setPlaceOfDelivery(e.target.value)}
                    placeholder="TBA"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Vessel / Voyage / Flag
                  </label>
                  <input
                    value={vesselVoyageFlag}
                    onChange={(e) => setVesselVoyageFlag(e.target.value)}
                    placeholder="TBA"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Notify Party (mặc định điền sẵn, có thể sửa/xóa)
                  </label>
                  <input
                    value={notifyParty}
                    onChange={(e) => setNotifyParty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Goods Description
                  </label>
                  <input
                    value={goodsDescription}
                    onChange={(e) => setGoodsDescription(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#e9e2d5] bg-white p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Số ngày thanh toán (Điều 2)
                </label>
                <input
                  type="number"
                  min={0}
                  value={paymentDays}
                  onChange={(e) => setPaymentDays(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Thuế GTGT (2 chế độ: % hoặc VNĐ trực tiếp)
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={taxMode}
                    onChange={(e) =>
                      setTaxMode(e.target.value as "PERCENT" | "FIXED_AMOUNT")
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    <option value="PERCENT">%</option>
                    <option value="FIXED_AMOUNT">VNĐ</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={taxValue}
                    onChange={(e) => setTaxValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Line Items */}
          <div className="space-y-2 rounded-xl border border-[#e9e2d5] bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0d1b2a]">
                Danh sách Hàng hóa / Dịch vụ ({currency})
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {scope === "EXPORT" && shipments.length > 0 && (
                  <>
                    <select
                      value={shipmentId}
                      onChange={(e) => setShipmentId(e.target.value)}
                      className="max-w-[210px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="">
                        -- Kéo SL từ Hồ sơ CONT (tùy chọn) --
                      </option>
                      {shipments.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} · {s.buyerName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!shipmentId || pullingCont}
                      onClick={() => handlePullFromCont(shipmentId)}
                      className="rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-40"
                    >
                      {pullingCont ? "Đang kéo..." : "Kéo SL thực đóng"}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setLines([
                      ...lines,
                      {
                        itemName: "",
                        specification: "",
                        unitLabel: scope === "EXPORT" ? "MT" : "KG",
                        quantity: "1",
                        unitPrice: "0",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#217d3d] px-2 py-1 text-[11px] font-semibold text-[#217d3d]"
                >
                  <Plus className="h-3 w-3" /> Thêm dòng
                </button>
              </div>
            </div>

            {lines.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-2"
              >
                <input
                  value={row.itemName}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx].itemName = e.target.value;
                    setLines(next);
                  }}
                  required
                  placeholder="Tên hàng hóa *"
                  className="col-span-12 rounded border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-4"
                />
                <input
                  value={row.specification}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx].specification = e.target.value;
                    setLines(next);
                  }}
                  placeholder="Quy cách"
                  className="col-span-12 rounded border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-3"
                />
                <input
                  value={row.unitLabel}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx].unitLabel = e.target.value;
                    setLines(next);
                  }}
                  placeholder="ĐVT"
                  className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-1"
                />
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={row.quantity}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx].quantity = e.target.value;
                    setLines(next);
                  }}
                  placeholder="SL"
                  className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1 text-right text-xs sm:col-span-2"
                />
                <div className="col-span-5 flex items-center gap-1 sm:col-span-2">
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={row.unitPrice}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].unitPrice = e.target.value;
                      setLines(next);
                    }}
                    placeholder="Đơn giá"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-right text-xs"
                  />
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setLines(lines.filter((_, i) => i !== idx))
                      }
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {/* Totals & Say-in-Words Preview */}
            <div className="rounded-lg bg-[#eef7f1] p-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-[#217d3d]">
                <span>
                  {scope === "EXPORT"
                    ? liveLogistics.totalRowLabel
                    : "TỔNG CỘNG THANH TOÁN"}
                </span>
                <span className="font-mono text-sm">
                  {currency === "USD"
                    ? `$${formatUsdAmount(liveTotals.totalAmount)}`
                    : `${Math.round(liveTotals.totalAmount).toLocaleString("vi-VN")} VNĐ`}
                </span>
              </div>
              <div className="mt-1 text-[11px] italic text-slate-700">
                {currency === "USD"
                  ? usdToEnglishWords(liveTotals.totalAmount, true)
                  : vndToVietnameseWords(liveTotals.totalAmount)}
              </div>
            </div>
          </div>

          {/* Bank Account + Deposit + CI Actual Received Override */}
          {scope === "EXPORT" &&
            (docType === "PROFORMA_INVOICE" ||
              docType === "COMMERCIAL_INVOICE" ||
              docType === "SALES_CONTRACT") && (
              <div className="space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tài khoản Ngân hàng Công ty (tự đổ lên PI/CI)
                    </label>
                    <select
                      value={bankAccountId}
                      onChange={(e) => setBankAccountId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="">
                        -- Chọn tài khoản ngân hàng công ty --
                      </option>
                      {banks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label} — {b.accountNumber} ({b.currency})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tiền cọc (Linh hoạt % hoặc USD làm tròn)
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={depositMode}
                        onChange={(e) =>
                          setDepositMode(
                            e.target.value as "PERCENT" | "FIXED_AMOUNT",
                          )
                        }
                        className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
                      >
                        <option value="PERCENT">% Tổng tiền</option>
                        <option value="FIXED_AMOUNT">USD cố định</option>
                      </select>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={depositRateOrFixed}
                        onChange={(e) => {
                          setInheritedDepositExpected("");
                          setDepositRateOrFixed(e.target.value);
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* CI Actual Received Bank Shortfall Override */}
                {docType === "COMMERCIAL_INVOICE" && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs">
                    <label className="inline-flex items-center gap-2 font-semibold text-amber-900">
                      <input
                        type="checkbox"
                        checked={overrideDepositActual}
                        onChange={(e) => {
                          setOverrideDepositActual(e.target.checked);
                          if (e.target.checked && !depositActualReceived) {
                            setDepositActualReceived(
                              String(liveTotals.depositExpectedAmount),
                            );
                          }
                        }}
                      />
                      Nhập số tiền cọc thực nhận (xử lý khách chuyển thiếu phí
                      ngân hàng)
                    </label>
                    {overrideDepositActual && (
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div>
                          <div className="text-[11px] text-slate-600">
                            Cọc dự kiến (PI)
                          </div>
                          <div className="font-mono font-bold">
                            ${formatUsdAmount(liveTotals.depositExpectedAmount)}
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">
                            Thực nhận về TK (USD)
                          </label>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={depositActualReceived}
                            onChange={(e) =>
                              setDepositActualReceived(e.target.value)
                            }
                            className="w-full rounded border border-amber-400 bg-white px-2 py-1 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-600">
                            Bù vào đợt cuối
                          </div>
                          <div className="font-mono font-bold text-[#f26b1d]">
                            +${formatUsdAmount(liveTotals.bankFeeShortfall)} →
                            Còn lại $
                            {formatUsdAmount(liveTotals.balanceDueAmount)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

          {/* Export Required Documents (3x2 Checked-Only) */}
          {scope === "EXPORT" && (
            <div className="space-y-2 rounded-xl border border-[#e9e2d5] bg-white p-3">
              <div className="text-xs font-bold text-[#0d1b2a]">
                Documents Required (Chỉ in các mục được tick — dàn gọn 3 cột × 2
                hàng)
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {requiredDocs.map((item, idx) => (
                  <label
                    key={item.key}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => {
                        const next = [...requiredDocs];
                        next[idx] = { ...item, checked: e.target.checked };
                        setRequiredDocs(next);
                      }}
                    />
                    {item.label}
                  </label>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  value={newReqDocLabel}
                  onChange={(e) => setNewReqDocLabel(e.target.value)}
                  placeholder="Thêm chứng từ khác (VD: Packing Declaration cho Úc)..."
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const label = newReqDocLabel.trim();
                    if (!label) return;
                    setRequiredDocs([
                      ...requiredDocs,
                      {
                        key: `custom-${Date.now()}`,
                        label,
                        checked: true,
                        isCustom: true,
                      },
                    ]);
                    setNewReqDocLabel("");
                  }}
                  className="rounded-lg border border-[#217d3d] px-3 py-1.5 text-xs font-semibold text-[#217d3d]"
                >
                  + Thêm
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
            {scope === "EXPORT" ? (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={showSampleStamp}
                  onChange={(e) => setShowSampleStamp(e.target.checked)}
                />
                Chèn mộc đỏ &amp; chữ ký Giám đốc (theo mẫu Word VietArgo)
              </label>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingDoc}
                className="rounded-lg bg-[#217d3d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#196330] disabled:opacity-50"
              >
                {savingDoc
                  ? "Đang lưu..."
                  : editingId
                    ? "Cập nhật chứng từ"
                    : "Lưu chứng từ"}
              </button>
            </div>
          </div>
        </form>
      </Modal>
  );
}
