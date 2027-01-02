"use client";

import React from "react";
import { Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { formatUsd as fmtUsd, formatVnd as fmtVnd } from "@/lib/format";
import { CleanNumberInput, CurrencyInput } from "@/components/ui/NumericInputs";
import type {
  ChargeBasisType,
  CostGroupType,
  CurrencyType,
  LocalChargeInputRow,
} from "@/lib/costing";
import type { ShipmentCostingResult } from "./types";

export interface ShipmentTab3LocalChargesProps {
  containerCount: number;
  estimatedFxRate: number;
  actualFxRate: string;
  setActualFxRate: React.Dispatch<React.SetStateAction<string>>;
  sellingIncoterm: "FOB" | "CFR" | "CIF";
  setSellingIncoterm: React.Dispatch<React.SetStateAction<"FOB" | "CFR" | "CIF">>;
  sellingPriceUsd: string;
  setSellingPriceUsd: React.Dispatch<React.SetStateAction<string>>;
  setLocalCharges: React.Dispatch<React.SetStateAction<LocalChargeInputRow[]>>;
  costing: ShipmentCostingResult;
  saving: boolean;
  handleFetchLiveActualFx: () => Promise<void>;
  handleSaveCosts: () => Promise<void>;
}

export function ShipmentTab3LocalCharges({
  containerCount,
  estimatedFxRate,
  actualFxRate,
  setActualFxRate,
  sellingIncoterm,
  setSellingIncoterm,
  sellingPriceUsd,
  setSellingPriceUsd,
  setLocalCharges,
  costing,
  saving,
  handleFetchLiveActualFx,
  handleSaveCosts,
}: ShipmentTab3LocalChargesProps) {
  const oceanInsRows = costing.charges
    .map((row, origIdx) => ({ row, origIdx }))
    .filter(
      ({ row }) =>
        row.costGroup === "OCEAN_FREIGHT" || row.costGroup === "INSURANCE_CIF",
    );
  const fobRows = costing.charges
    .map((row, origIdx) => ({ row, origIdx }))
    .filter(({ row }) => row.costGroup === "LOCAL_FOB");
  const otherRows = costing.charges
    .map((row, origIdx) => ({ row, origIdx }))
    .filter(({ row }) => row.costGroup === "OTHER");

  const chargeGroups = [
    {
      id: "OCEAN_CIF",
      title: "NHÓM 1 · CƯỚC BIỂN (O.F) & BẢO HIỂM (CIF)",
      rows: oceanInsRows,
      subtotalVnd: oceanInsRows.reduce((s, x) => s + x.row.totalVnd, 0),
      headerCls: "bg-blue-700 text-white",
      cardCls: "border-blue-300 border-l-4 border-l-blue-600 bg-blue-50/90",
      rowCls: "bg-blue-50/85 border-l-4 border-l-blue-600 font-semibold",
    },
    {
      id: "LOCAL_FOB",
      title: "NHÓM 2 · CHI PHÍ NỘI ĐỊA (FOB)",
      rows: fobRows,
      subtotalVnd: fobRows.reduce((s, x) => s + x.row.totalVnd, 0),
      headerCls: "bg-[#1b6b34] text-white",
      cardCls: "border-emerald-300 border-l-4 border-l-[#217d3d] bg-emerald-50/75",
      rowCls: "bg-emerald-50/65 border-l-4 border-l-[#217d3d]",
    },
    ...(otherRows.length > 0
      ? [
          {
            id: "OTHER",
            title: "NHÓM 3 · CHI PHÍ KHÁC (PHÁT SINH)",
            rows: otherRows,
            subtotalVnd: otherRows.reduce((s, x) => s + x.row.totalVnd, 0),
            headerCls: "bg-amber-600 text-white",
            cardCls:
              "border-amber-300 border-l-4 border-l-amber-600 bg-amber-50/90",
            rowCls: "bg-amber-50/80 border-l-4 border-l-amber-600",
          },
        ]
      : []),
  ];

  return (
        <div className="space-y-5">
          {/* Dual FX Snapshot & Selling Price Bar */}
          <div className="grid gap-4 rounded-xl border border-[#e9e2d5] bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs font-bold text-slate-500">
                Tỷ giá dự toán (GĐ 1 · Khóa)
              </div>
              <div className="mt-1 text-lg font-extrabold text-[#0d1b2a]">
                {fmtVnd(estimatedFxRate)} VNĐ
              </div>
            </div>
            <div>
              <label className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Tỷ giá thực xuất (GĐ 2)</span>
                <button
                  type="button"
                  onClick={handleFetchLiveActualFx}
                  className="inline-flex items-center gap-1 text-[11px] text-[#217d3d] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" /> Hôm nay
                </button>
              </label>
              <CurrencyInput
                value={actualFxRate ? Number(actualFxRate) : 0}
                currency="VND"
                placeholder="Nhập khi xuất hàng..."
                onChange={(val) => setActualFxRate(val > 0 ? String(val) : "")}
                className="mt-1 w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm font-bold font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Điều kiện bán / Giá bán (USD)
              </label>
              <div className="mt-1 flex gap-1.5">
                <select
                  value={sellingIncoterm}
                  onChange={(e) =>
                    setSellingIncoterm(e.target.value as "FOB" | "CFR" | "CIF")
                  }
                  className="rounded-lg border border-[#d6cfc2] bg-white px-2 py-1.5 text-xs font-bold"
                >
                  <option value="FOB">FOB</option>
                  <option value="CFR">CFR</option>
                  <option value="CIF">CIF</option>
                </select>
                <CurrencyInput
                  value={sellingPriceUsd ? Number(sellingPriceUsd) : 0}
                  currency="USD"
                  placeholder="Tổng USD bán"
                  onChange={(val) =>
                    setSellingPriceUsd(val > 0 ? String(val) : "")
                  }
                  className="w-full rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 text-sm font-bold font-mono"
                />
              </div>
            </div>
            <div className="rounded-lg bg-[#eef7f1] p-2.5">
              <div className="text-[11px] font-semibold text-[#1f5c3a]">
                Tỷ giá đang tính ({containerCount} cont)
              </div>
              <div className="text-lg font-extrabold text-[#217d3d]">
                {fmtVnd(costing.fxRateUsed)} VNĐ/USD
              </div>
              {costing.fxVarianceVnd !== null && (
                <div className="text-[11px] font-semibold text-amber-800">
                  Lệch tỷ giá: {costing.fxVarianceVnd >= 0 ? "+" : ""}
                  {fmtVnd(costing.fxVarianceVnd)} VNĐ
                </div>
              )}
            </div>
          </div>

          {/* 17-Row Excel Table (Mobile Cards + Zero-Overflow Compact Desktop Table) */}
          <div className="rounded-xl border border-[#e9e2d5] bg-white p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0d1b2a]">
                Bảng Chi phí nội địa &amp; Cước biển ({costing.charges.length}{" "}
                dòng)
              </div>
              <button
                type="button"
                onClick={() =>
                  setLocalCharges((prev) => [
                    ...prev,
                    {
                      sortOrder: prev.length + 1,
                      chargeName: "Phí phát sinh",
                      costGroup: "OTHER",
                      chargeBasis: "PER_CONTAINER",
                      unitLabel: "Cont",
                      quantity: containerCount,
                      rateAmount: 0,
                      currency: "VND",
                      vatPct: 8,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-full border border-[#0d1b2a] px-3 py-1 text-xs font-bold hover:bg-stone-50"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm dòng phí
              </button>
            </div>

            {/* Mobile Cards (< md) — Grouped by O.F/CIF vs FOB */}
            <div className="space-y-4 md:hidden">
              {chargeGroups.map((grp) => (
                <div key={grp.id} className="space-y-2">
                  <div
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-[11px] font-extrabold ${grp.headerCls}`}
                  >
                    <span>
                      {grp.title} ({grp.rows.length})
                    </span>
                    <span className="font-mono">{fmtVnd(grp.subtotalVnd)} ₫</span>
                  </div>
                  {grp.rows.map(({ row, origIdx: idx }) => (
                    <div
                      key={idx}
                      className={`space-y-2 rounded-lg border p-3 text-xs ${grp.cardCls}`}
                    >
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={row.chargeName}
                        onChange={(e) =>
                          setLocalCharges((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? { ...r, chargeName: e.target.value }
                                : r,
                            ),
                          )
                        }
                        className="min-w-0 flex-1 rounded border border-[#d6cfc2] bg-white px-2 py-1.5 font-bold text-[#0d1b2a]"
                      />
                      <select
                        value={row.costGroup}
                        onChange={(e) =>
                          setLocalCharges((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    costGroup: e.target.value as CostGroupType,
                                  }
                                : r,
                            ),
                          )
                        }
                        className="rounded border border-[#d6cfc2] bg-white px-1.5 py-1.5 text-[11px] font-semibold"
                      >
                        <option value="LOCAL_FOB">FOB</option>
                        <option value="OCEAN_FREIGHT">O.F</option>
                        <option value="INSURANCE_CIF">CIF</option>
                        <option value="OTHER">Khác</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setLocalCharges((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Xóa dòng phí"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                          SL
                        </label>
                        {row.chargeBasis === "PER_SHIPMENT" ||
                        row.chargeBasis === "PER_CONTAINER" ? (
                          <div className="rounded border border-[#e9e2d5] bg-stone-50 px-2 py-1.5 text-center font-mono font-bold">
                            {row.effectiveQty}
                          </div>
                        ) : (
                          <CleanNumberInput
                            value={row.quantity}
                            onChange={(val) =>
                              setLocalCharges((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, quantity: val } : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-center font-mono"
                          />
                        )}
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                          Cơ chế
                        </label>
                        <select
                          value={row.chargeBasis}
                          onChange={(e) =>
                            setLocalCharges((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      chargeBasis: e.target
                                        .value as ChargeBasisType,
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-1.5 py-1.5 text-[11px]"
                        >
                          <option value="PER_SHIPMENT">Lô (Set)</option>
                          <option value="PER_CONTAINER">× Cont</option>
                          <option value="PER_DAY">Ngày</option>
                          <option value="MANUAL">Tay</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                          VAT %
                        </label>
                        <CleanNumberInput
                          value={row.vatPct}
                          max={20}
                          onChange={(val) =>
                            setLocalCharges((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, vatPct: val } : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                        Đơn giá (Rate / Amount)
                      </label>
                      <div className="flex overflow-hidden rounded border border-[#d6cfc2] bg-white">
                        <CurrencyInput
                          value={row.rateAmount}
                          currency={row.currency}
                          onChange={(val) =>
                            setLocalCharges((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, rateAmount: val } : r,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 border-0 px-2 py-1.5 text-right font-mono focus:outline-none"
                        />
                        <select
                          value={row.currency}
                          onChange={(e) =>
                            setLocalCharges((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      currency: e.target.value as CurrencyType,
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="border-l border-[#d6cfc2] bg-stone-50 px-2 py-1.5 text-[11px] font-bold"
                        >
                          <option value="USD">USD</option>
                          <option value="VND">VNĐ</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#e9e2d5] pt-1.5 text-[11px]">
                      <span className="text-slate-500">
                        Net:{" "}
                        <strong className="font-mono text-slate-700">
                          {fmtVnd(row.netVnd)}
                        </strong>{" "}
                        · VAT:{" "}
                        <strong className="font-mono text-slate-600">
                          {fmtVnd(row.vatVnd)}
                        </strong>
                      </span>
                      <span className="font-mono text-xs font-extrabold text-[#0d1b2a]">
                        {fmtVnd(row.totalVnd)} ₫
                      </span>
                    </div>
                  </div>
                  ))}
                </div>
              ))}

              {/* Mobile Total Card */}
              <div className="rounded-lg border-2 border-[#0d1b2a] bg-sky-50 p-3 text-xs">
                <div className="flex items-center justify-between font-extrabold text-[#0d1b2a]">
                  <span>TỔNG CHI PHÍ NỘI ĐỊA + O.F</span>
                  <span className="font-mono text-sm text-red-700">
                    {fmtVnd(costing.chargesGrandTotalVnd)} VNĐ
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-slate-600">
                  <span>Net: {fmtVnd(costing.chargesNetVnd)} ₫</span>
                  <span>VAT: {fmtVnd(costing.chargesVatVnd)} ₫</span>
                </div>
              </div>
            </div>

            {/* Desktop Compact Table (md+ — fits 100% cleanly without clipping!) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] text-[11px] font-bold text-slate-600">
                    <th className="px-1.5 py-2">Charge</th>
                    <th className="px-1 py-2">Nhóm</th>
                    <th className="px-1 py-2 text-center">SL</th>
                    <th className="px-1 py-2">Cơ chế</th>
                    <th className="px-1.5 py-2 text-right">Rate / Tiền tệ</th>
                    <th className="px-1 py-2 text-right">VAT%</th>
                    <th className="px-1.5 py-2 text-right">Net (VNĐ)</th>
                    <th className="px-1.5 py-2 text-right">VAT</th>
                    <th className="px-1.5 py-2 text-right">Total (VNĐ)</th>
                    <th className="w-6 px-0.5 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/70">
                  {chargeGroups.map((grp) => (
                    <React.Fragment key={grp.id}>
                      <tr className={grp.headerCls}>
                        <td
                          colSpan={8}
                          className="px-2.5 py-2 text-[11px] font-extrabold tracking-wide"
                        >
                          {grp.title} ({grp.rows.length} dòng)
                        </td>
                        <td
                          colSpan={2}
                          className="whitespace-nowrap px-2 py-2 text-right font-mono text-xs font-extrabold"
                        >
                          {fmtVnd(grp.subtotalVnd)} ₫
                        </td>
                      </tr>
                      {grp.rows.map(({ row, origIdx: idx }) => {
                        const isGreen = row.chargeBasis === "PER_SHIPMENT";
                        return (
                          <tr key={idx} className={grp.rowCls}>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={row.chargeName}
                            onChange={(e) =>
                              setLocalCharges((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, chargeName: e.target.value }
                                    : r,
                                ),
                              )
                            }
                            className="w-full min-w-[115px] max-w-[165px] rounded border border-[#d6cfc2] bg-white px-1.5 py-1 font-semibold"
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <select
                            value={row.costGroup}
                            onChange={(e) =>
                              setLocalCharges((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        costGroup: e.target
                                          .value as CostGroupType,
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="rounded border border-[#d6cfc2] bg-white px-1 py-1 text-[11px]"
                          >
                            <option value="LOCAL_FOB">FOB</option>
                            <option value="OCEAN_FREIGHT">O.F</option>
                            <option value="INSURANCE_CIF">CIF</option>
                            <option value="OTHER">Khác</option>
                          </select>
                        </td>
                        <td
                          className={`px-1 py-1.5 text-center font-bold ${
                            isGreen ? "bg-[#82c91e]/35 text-[#1f5c3a]" : ""
                          }`}
                        >
                          {row.chargeBasis === "PER_SHIPMENT" ||
                          row.chargeBasis === "PER_CONTAINER" ? (
                            row.effectiveQty
                          ) : (
                            <CleanNumberInput
                              value={row.quantity}
                              onChange={(val) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, quantity: val } : r,
                                  ),
                                )
                              }
                              className="w-10 rounded border border-[#d6cfc2] bg-white px-1 py-0.5 text-center font-mono"
                            />
                          )}
                        </td>
                        <td className="px-1 py-1.5">
                          <select
                            value={row.chargeBasis}
                            onChange={(e) =>
                              setLocalCharges((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        chargeBasis: e.target
                                          .value as ChargeBasisType,
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="rounded border border-[#d6cfc2] bg-white px-1 py-1 text-[11px]"
                          >
                            <option value="PER_SHIPMENT">Lô (Set)</option>
                            <option value="PER_CONTAINER">× Cont</option>
                            <option value="PER_DAY">Ngày</option>
                            <option value="MANUAL">Tay</option>
                          </select>
                        </td>
                        <td className="px-1.5 py-1.5 text-right">
                          <div className="inline-flex w-36 overflow-hidden rounded border border-[#d6cfc2] bg-white">
                            <CurrencyInput
                              value={row.rateAmount}
                              currency={row.currency}
                              onChange={(val) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, rateAmount: val } : r,
                                  ),
                                )
                              }
                              className="min-w-0 flex-1 border-0 px-1.5 py-1 text-right font-mono focus:outline-none"
                            />
                            <select
                              value={row.currency}
                              onChange={(e) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          currency: e.target
                                            .value as CurrencyType,
                                        }
                                      : r,
                                  ),
                                )
                              }
                              className="border-l border-[#d6cfc2] bg-stone-50 px-1 py-1 text-[11px] font-bold"
                            >
                              <option value="USD">USD</option>
                              <option value="VND">VNĐ</option>
                            </select>
                          </div>
                        </td>
                        <td className="px-1 py-1.5 text-right">
                          <div className="inline-flex items-center overflow-hidden rounded border border-[#d6cfc2] bg-white">
                            <CleanNumberInput
                              value={
                                row.taxMode === "FIXED_AMOUNT"
                                  ? row.fixedVatAmount || 0
                                  : row.vatPct
                              }
                              max={
                                row.taxMode === "FIXED_AMOUNT" ? undefined : 20
                              }
                              onChange={(val) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? row.taxMode === "FIXED_AMOUNT"
                                        ? { ...r, fixedVatAmount: val }
                                        : { ...r, vatPct: val }
                                      : r,
                                  ),
                                )
                              }
                              className="w-14 bg-white px-1 py-1 text-right font-mono focus:outline-none"
                            />
                            <select
                              value={row.taxMode || "PERCENT"}
                              onChange={(e) =>
                                setLocalCharges((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          taxMode: e.target.value as
                                            | "PERCENT"
                                            | "FIXED_AMOUNT",
                                        }
                                      : r,
                                  ),
                                )
                              }
                              className="border-l border-[#d6cfc2] bg-stone-50 px-0.5 py-1 text-[10px] font-bold"
                            >
                              <option value="PERCENT">%</option>
                              <option value="FIXED_AMOUNT">₫</option>
                            </select>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono tabular-nums">
                          {fmtVnd(row.netVnd)}
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono tabular-nums text-slate-500">
                          {fmtVnd(row.vatVnd)}
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono font-bold tabular-nums text-[#0d1b2a]">
                          {fmtVnd(row.totalVnd)}
                        </td>
                        <td className="px-0.5 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setLocalCharges((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="text-slate-400 hover:text-red-600"
                            aria-label="Xóa dòng phí"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#0d1b2a] bg-sky-50 font-extrabold text-[#0d1b2a]">
                    <td colSpan={6} className="px-1.5 py-2.5 text-right">
                      TỔNG CHI PHÍ NỘI ĐỊA + O.F
                    </td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right font-mono tabular-nums">
                      {fmtVnd(costing.chargesNetVnd)}
                    </td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right font-mono tabular-nums">
                      {fmtVnd(costing.chargesVatVnd)}
                    </td>
                    <td className="whitespace-nowrap px-1.5 py-2.5 text-right font-mono tabular-nums text-red-700">
                      {fmtVnd(costing.chargesGrandTotalVnd)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Executive FOB / CFR / CIF & Margin Summary */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border-2 border-[#217d3d] bg-[#eef7f1] p-4">
              <div className="text-xs font-bold text-[#1f5c3a]">
                GIÁ FOB (Xưởng + Bao bì + Nội địa)
              </div>
              <div className="mt-1 text-lg font-extrabold text-[#0d1b2a]">
                {fmtVnd(costing.fobTotalVnd)} VNĐ
              </div>
              <div className="text-xs font-semibold text-[#217d3d]">
                ${fmtUsd(costing.fobTotalUsd)}
                {costing.fobUsdPerMt !== null &&
                  ` · $${fmtUsd(costing.fobUsdPerMt)}/MT`}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
              <div className="text-xs font-bold text-slate-500">
                GIÁ CFR (FOB + Cước biển O.F)
              </div>
              <div className="mt-1 text-lg font-extrabold text-[#0d1b2a]">
                {fmtVnd(costing.cfrTotalVnd)} VNĐ
              </div>
              <div className="text-xs font-semibold text-slate-600">
                ${fmtUsd(costing.cfrTotalUsd)}
                {costing.cfrUsdPerMt !== null &&
                  ` · $${fmtUsd(costing.cfrUsdPerMt)}/MT`}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
              <div className="text-xs font-bold text-slate-500">
                GIÁ CIF (CFR + Bảo hiểm)
              </div>
              <div className="mt-1 text-lg font-extrabold text-[#0d1b2a]">
                {fmtVnd(costing.cifTotalVnd)} VNĐ
              </div>
              <div className="text-xs font-semibold text-slate-600">
                ${fmtUsd(costing.cifTotalUsd)}
                {costing.cifUsdPerMt !== null &&
                  ` · $${fmtUsd(costing.cifUsdPerMt)}/MT`}
              </div>
            </div>

            <div className="rounded-xl border border-[#e9e2d5] bg-white p-4">
              <div className="text-xs font-bold text-slate-500">
                Lãi gộp ước tính ({sellingIncoterm})
              </div>
              {costing.estimatedProfitUsd !== null ? (
                <>
                  <div
                    className={`mt-1 text-lg font-extrabold ${
                      costing.estimatedProfitUsd >= 0
                        ? "text-[#217d3d]"
                        : "text-red-600"
                    }`}
                  >
                    ${fmtUsd(costing.estimatedProfitUsd)}
                  </div>
                  <div className="text-xs text-slate-600">
                    {fmtVnd(costing.estimatedProfitVnd || 0)} VNĐ
                  </div>
                </>
              ) : (
                <div className="mt-1 text-xs text-slate-400">
                  Nhập giá bán USD để tính lãi
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveCosts}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#f26b1d] px-6 py-2.5 text-sm font-extrabold text-white hover:bg-[#d95b14]"
          >
            <Save className="h-4 w-4" />
            {saving ? "Đang lưu..." : "Lưu toàn bộ bảng Chi phí & FOB/CFR"}
          </button>
        </div>
  );
}
