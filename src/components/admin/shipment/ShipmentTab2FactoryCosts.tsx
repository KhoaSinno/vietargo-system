"use client";

import React from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { formatVnd as fmtVnd } from "@/lib/format";
import { CleanNumberInput, CurrencyInput } from "@/components/ui/NumericInputs";
import type {
  CurrencyType,
  FactoryCostInputRow,
  PackagingCostInputRow,
} from "@/lib/costing";
import type {
  CatalogLists,
  PackagingSkuOption,
  ShipmentCostingResult,
} from "./types";

export interface ShipmentTab2FactoryCostsProps {
  factoryCosts: FactoryCostInputRow[];
  setFactoryCosts: React.Dispatch<React.SetStateAction<FactoryCostInputRow[]>>;
  hasPackagingCost: boolean;
  setHasPackagingCost: React.Dispatch<React.SetStateAction<boolean>>;
  packagingCosts: PackagingCostInputRow[];
  setPackagingCosts: React.Dispatch<React.SetStateAction<PackagingCostInputRow[]>>;
  packagingSkus: PackagingSkuOption[];
  catalog: CatalogLists;
  costing: ShipmentCostingResult;
  saving: boolean;
  handleSaveCosts: () => Promise<void>;
}

export function ShipmentTab2FactoryCosts({
  factoryCosts,
  setFactoryCosts,
  hasPackagingCost,
  setHasPackagingCost,
  packagingCosts,
  setPackagingCosts,
  packagingSkus,
  catalog,
  costing,
  saving,
  handleSaveCosts,
}: ShipmentTab2FactoryCostsProps) {
  return (
        <div className="space-y-5">
          {/* Sub-tab 1: Giá xưởng */}
          <div className="space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0d1b2a]">Giá xưởng</h2>
              <button
                type="button"
                onClick={() =>
                  setFactoryCosts((prev) => [
                    ...prev,
                    {
                      supplierId: catalog.suppliers[0]?.id || null,
                      productName: "Than đòn - Sì ke",
                      category: "Than xuất khẩu",
                      quantityKg: 10000,
                      unitPrice: 18000,
                      currency: "VND",
                      manualTax: 0,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-full bg-[#0d1b2a] px-3 py-1 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm dòng hàng
              </button>
            </div>

            {/* Mobile Cards: Giá xưởng */}
            <div className="space-y-2.5 md:hidden">
              {factoryCosts.map((fc, idx) => {
                const rowTotal =
                  (fc.currency === "USD"
                    ? fc.quantityKg * fc.unitPrice * costing.fxRateUsed
                    : fc.quantityKg * fc.unitPrice) *
                  (1 + (fc.manualTax || 0) / 100);
                return (
                  <div
                    key={idx}
                    className="space-y-2.5 rounded-lg border border-[#e9e2d5] bg-[#fffbf6]/60 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Tên hàng / Biến thể"
                        value={fc.productName}
                        onChange={(e) =>
                          setFactoryCosts((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? { ...r, productName: e.target.value }
                                : r,
                            ),
                          )
                        }
                        className="min-w-0 flex-1 rounded border border-[#d6cfc2] bg-white px-2 py-1.5 font-bold text-[#0d1b2a]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setFactoryCosts((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Xóa dòng"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Nhà cung cấp
                        </label>
                        <select
                          value={fc.supplierId || ""}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, supplierId: e.target.value || null }
                                  : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
                        >
                          <option value="">-- NCC --</option>
                          {catalog.suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Danh mục
                        </label>
                        <input
                          type="text"
                          value={fc.category || ""}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, category: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          SL (kg)
                        </label>
                        <CleanNumberInput
                          value={fc.quantityKg}
                          allowDecimal
                          onChange={(val) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, quantityKg: val } : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                          Thuế (%)
                        </label>
                        <CleanNumberInput
                          value={fc.manualTax}
                          allowDecimal
                          max={100}
                          onChange={(val) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, manualTax: val } : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-slate-500">
                        Đơn giá
                      </label>
                      <div className="flex overflow-hidden rounded border border-[#d6cfc2] bg-white">
                        <CurrencyInput
                          value={fc.unitPrice}
                          currency={fc.currency}
                          onChange={(val) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, unitPrice: val } : r,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 border-0 px-2 py-1.5 text-right font-mono focus:outline-none"
                        />
                        <select
                          value={fc.currency}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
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
                          <option value="VND">VNĐ</option>
                          <option value="USD">USD</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#e9e2d5] pt-2">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Thành tiền
                      </span>
                      <span className="font-mono text-sm font-extrabold text-[#0d1b2a]">
                        {fmtVnd(rowTotal)} VNĐ
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table: Giá xưởng (compact, zero-overflow) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                    <th className="px-1.5 py-2">Nhà cung cấp</th>
                    <th className="px-1.5 py-2">Tên hàng / Biến thể</th>
                    <th className="px-1.5 py-2">Danh mục</th>
                    <th className="px-1.5 py-2 text-right">SL (kg)</th>
                    <th className="px-1.5 py-2 text-right">Đơn giá</th>
                    <th className="px-1.5 py-2 text-right">Thuế %</th>
                    <th className="px-1.5 py-2 text-right">Thành tiền (VNĐ)</th>
                    <th className="w-7 px-1 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {factoryCosts.map((fc, idx) => (
                    <tr key={idx}>
                      <td className="px-1.5 py-1.5">
                        <select
                          value={fc.supplierId || ""}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, supplierId: e.target.value || null }
                                  : r,
                              ),
                            )
                          }
                          className="w-full min-w-[110px] max-w-[150px] rounded border border-[#d6cfc2] bg-white px-1.5 py-1"
                        >
                          <option value="">-- NCC --</option>
                          {catalog.suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          value={fc.productName}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, productName: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="w-full min-w-[120px] rounded border border-[#d6cfc2] px-2 py-1"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          value={fc.category || ""}
                          onChange={(e) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, category: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="w-24 rounded border border-[#d6cfc2] px-2 py-1"
                        />
                      </td>
                      <td className="px-1.5 py-1.5 text-right">
                        <CleanNumberInput
                          value={fc.quantityKg}
                          allowDecimal
                          onChange={(val) =>
                            setFactoryCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, quantityKg: val } : r,
                              ),
                            )
                          }
                          className="w-20 rounded border border-[#d6cfc2] px-1.5 py-1 text-right font-mono"
                        />
                      </td>
                      <td className="px-1.5 py-1.5 text-right">
                        <div className="inline-flex w-36 overflow-hidden rounded border border-[#d6cfc2] bg-white">
                          <CurrencyInput
                            value={fc.unitPrice}
                            currency={fc.currency}
                            onChange={(val) =>
                              setFactoryCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, unitPrice: val } : r,
                                ),
                              )
                            }
                            className="min-w-0 flex-1 border-0 px-1.5 py-1 text-right font-mono focus:outline-none"
                          />
                          <select
                            value={fc.currency}
                            onChange={(e) =>
                              setFactoryCosts((prev) =>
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
                            <option value="VND">VNĐ</option>
                            <option value="USD">USD</option>
                          </select>
                        </div>
                      </td>
                      <td className="px-1.5 py-1.5 text-right">
                        <div className="inline-flex items-center overflow-hidden rounded border border-[#d6cfc2] bg-white">
                          <CleanNumberInput
                            value={fc.manualTax}
                            allowDecimal
                            max={
                              fc.taxMode === "FIXED_AMOUNT" ? undefined : 100
                            }
                            onChange={(val) =>
                              setFactoryCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, manualTax: val } : r,
                                ),
                              )
                            }
                            className="w-16 px-1.5 py-1 text-right font-mono focus:outline-none"
                          />
                          <select
                            value={fc.taxMode || "PERCENT"}
                            onChange={(e) =>
                              setFactoryCosts((prev) =>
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
                            className="border-l border-[#d6cfc2] bg-stone-50 px-1 py-1 text-[10px] font-bold"
                          >
                            <option value="PERCENT">%</option>
                            <option value="FIXED_AMOUNT">VNĐ</option>
                          </select>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-1.5 text-right font-mono font-bold tabular-nums text-[#0d1b2a]">
                        {fmtVnd(
                          (() => {
                            const base =
                              fc.currency === "USD"
                                ? fc.quantityKg *
                                  fc.unitPrice *
                                  costing.fxRateUsed
                                : fc.quantityKg * fc.unitPrice;
                            const tax =
                              fc.taxMode === "FIXED_AMOUNT"
                                ? fc.currency === "USD"
                                  ? (fc.manualTax || 0) * costing.fxRateUsed
                                  : fc.manualTax || 0
                                : base * ((fc.manualTax || 0) / 100);
                            return base + tax;
                          })(),
                        )}
                      </td>
                      <td className="px-1 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setFactoryCosts((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-right text-sm font-bold text-[#0d1b2a]">
              Tổng Giá xưởng: {fmtVnd(costing.factoryTotalVnd)} VNĐ
            </div>
          </div>

          {/* Sub-tab 2: Giá bao bì (Optional — Default Free/Hidden) */}
          <div className="space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-5">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-[#0d1b2a]">
              <input
                type="checkbox"
                checked={hasPackagingCost}
                onChange={(e) => setHasPackagingCost(e.target.checked)}
                className="h-4 w-4 accent-[#217d3d]"
              />
              Giá bao bì
            </label>

            {hasPackagingCost && (
              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setPackagingCosts((prev) => [
                      ...prev,
                      {
                        packagingType: "Thùng carton",
                        quantity: 1000,
                        unitPrice: 12000,
                        currency: "VND",
                        manualTax: 0,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-[#0d1b2a] px-3 py-1 text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm dòng bao bì
                </button>

                {/* Mobile Cards: Giá bao bì */}
                <div className="space-y-2.5 md:hidden">
                  {packagingCosts.map((pk, idx) => (
                    <div
                      key={idx}
                      className="space-y-2 rounded-lg border border-[#e9e2d5] bg-[#fffbf6]/60 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={pk.packagingType}
                          onChange={(e) =>
                            setPackagingCosts((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, packagingType: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="flex-1 rounded border border-[#d6cfc2] bg-white px-2 py-1.5 font-bold"
                        >
                          <option value="Thùng carton">Thùng carton</option>
                          <option value="Bao PP">Bao PP</option>
                          <option value="Bao OPP">Bao OPP</option>
                          <option value="Bao giấy Kraft">Bao giấy Kraft</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setPackagingCosts((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="mb-0.5 block text-[11px] text-slate-500">
                            SL
                          </label>
                          <CleanNumberInput
                            value={pk.quantity}
                            onChange={(val) =>
                              setPackagingCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, quantity: val } : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] text-slate-500">
                            Đơn giá
                          </label>
                          <CurrencyInput
                            value={pk.unitPrice}
                            currency="VND"
                            onChange={(val) =>
                              setPackagingCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, unitPrice: val } : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] text-slate-500">
                            Thuế %
                          </label>
                          <CleanNumberInput
                            value={pk.manualTax}
                            allowDecimal
                            max={100}
                            onChange={(val) =>
                              setPackagingCosts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, manualTax: val } : r,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#d6cfc2] bg-white px-2 py-1.5 text-right font-mono"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#e9e2d5] pt-1.5">
                        <span className="text-[11px] text-slate-500">
                          Thành tiền
                        </span>
                        <span className="font-mono font-extrabold text-[#0d1b2a]">
                          {fmtVnd(
                            pk.quantity *
                              pk.unitPrice *
                              (1 + (pk.manualTax || 0) / 100),
                          )}{" "}
                          VNĐ
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table: Giá bao bì */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-semibold text-slate-600">
                        <th className="px-2 py-2">Loại bao bì</th>
                        <th className="px-2 py-2 text-right">Số lượng</th>
                        <th className="px-2 py-2 text-right">Đơn giá (VNĐ)</th>
                        <th className="px-2 py-2 text-right">Thuế (%)</th>
                        <th className="px-2 py-2 text-right">Thành tiền</th>
                        <th className="w-8 px-1 py-2"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {packagingCosts.map((pk, idx) => (
                        <tr key={idx}>
                          <td className="px-2 py-1.5">
                            <select
                              value={pk.packagingType}
                              onChange={(e) =>
                                setPackagingCosts((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, packagingType: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                              className="rounded border border-[#d6cfc2] bg-white px-2 py-1"
                            >
                              <option value="Thùng carton">Thùng carton</option>
                              <option value="Bao PP">Bao PP</option>
                              <option value="Bao OPP">Bao OPP</option>
                              <option value="Bao giấy Kraft">
                                Bao giấy Kraft
                              </option>
                            </select>
                            {packagingSkus.length > 0 && (
                              <select
                                value={pk.packagingSkuId || ""}
                                onChange={(e) => {
                                  const sku = packagingSkus.find(
                                    (s) => s.id === e.target.value,
                                  );
                                  setPackagingCosts((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            packagingSkuId:
                                              e.target.value || null,
                                            ...(sku
                                              ? {
                                                  packagingType: sku.name,
                                                  unitPrice:
                                                    Number(
                                                      sku.defaultUnitPrice,
                                                    ) || r.unitPrice,
                                                }
                                              : {}),
                                          }
                                        : r,
                                    ),
                                  );
                                }}
                                className="mt-1 block w-full rounded border border-[#cbe3d4] bg-[#eef7f1] px-1.5 py-0.5 text-[10px] font-semibold text-[#1f5c3a]"
                              >
                                <option value="">
                                  -- Không trừ Kho Bao bì --
                                </option>
                                {packagingSkus.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    Kho: {s.skuCode} (Tồn{" "}
                                    {s.balanceQty.toLocaleString("vi-VN")})
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <CleanNumberInput
                              value={pk.quantity}
                              onChange={(val) =>
                                setPackagingCosts((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, quantity: val } : r,
                                  ),
                                )
                              }
                              className="w-24 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <CurrencyInput
                              value={pk.unitPrice}
                              currency="VND"
                              onChange={(val) =>
                                setPackagingCosts((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, unitPrice: val } : r,
                                  ),
                                )
                              }
                              className="w-28 rounded border border-[#d6cfc2] px-2 py-1 text-right font-mono"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <div className="inline-flex items-center overflow-hidden rounded border border-[#d6cfc2] bg-white">
                              <CleanNumberInput
                                value={pk.manualTax}
                                allowDecimal
                                max={
                                  pk.taxMode === "FIXED_AMOUNT"
                                    ? undefined
                                    : 100
                                }
                                onChange={(val) =>
                                  setPackagingCosts((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, manualTax: val } : r,
                                    ),
                                  )
                                }
                                className="w-16 px-1.5 py-1 text-right font-mono focus:outline-none"
                              />
                              <select
                                value={pk.taxMode || "PERCENT"}
                                onChange={(e) =>
                                  setPackagingCosts((prev) =>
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
                                className="border-l border-[#d6cfc2] bg-stone-50 px-1 py-1 text-[10px] font-bold"
                              >
                                <option value="PERCENT">%</option>
                                <option value="FIXED_AMOUNT">VNĐ</option>
                              </select>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono font-bold tabular-nums">
                            {fmtVnd(
                              (() => {
                                const base = pk.quantity * pk.unitPrice;
                                const tax =
                                  pk.taxMode === "FIXED_AMOUNT"
                                    ? pk.manualTax || 0
                                    : base * ((pk.manualTax || 0) / 100);
                                return base + tax;
                              })(),
                            )}{" "}
                            VNĐ
                          </td>
                          <td className="px-1 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setPackagingCosts((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveCosts}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white"
          >
            <Save className="h-4 w-4" />{" "}
            {saving ? "Đang lưu..." : "Lưu Giá vốn tiền hàng"}
          </button>
        </div>
  );
}
