"use client";

import React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, Printer } from "lucide-react";
import type { ActualLoadingRowInput } from "@/engine/actual-row-builder";

const ActualRowLoading3D = dynamic(
  () => import("./ActualRowLoading3D").then((m) => m.ActualRowLoading3D),
  { ssr: false },
);

export interface LoadingReportPhotoDto {
  slotIndex: number;
  caption: string | null;
  url: string;
}

export interface LoadingReportContainerDto {
  id: string;
  seqNo: number;
  containerNumber: string | null;
  sealNumber: string | null;
  loadingDate: string | null;
  truckPlate: string | null;
  driverName: string | null;
  driverPhone: string | null;
  supervisorName: string | null;
  loadItems: {
    skuLabel: string;
    actualQty: number;
    unitNetWeightKg: number;
    totalNetWeightKg: number;
  }[];
  loadingRows: ActualLoadingRowInput[];
  photos: LoadingReportPhotoDto[];
}

interface LoadingReportViewProps {
  lang: "vi" | "en";
  /** True ONLY for Boss/Internal report; False for Foreign Buyer report */
  include3D: boolean;
  shipment: {
    id: string;
    code: string;
    buyerName: string;
    containerCount: number;
    containerType: string;
    charcoalNylonWrap: boolean;
    polPort: string | null;
    podPort: string | null;
    shippingLineName: string | null;
    loadingLocationName: string | null;
    containers: LoadingReportContainerDto[];
  };
}

export function LoadingReportView({
  lang,
  include3D,
  shipment,
}: LoadingReportViewProps) {
  const isEn = lang === "en";

  return (
    <div className="mx-auto max-w-[210mm] space-y-6 bg-white p-4 text-[#0d1b2a] print:max-w-none print:p-0">
      {/* Toolbar (hidden on print) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e9e2d5] bg-[#fffbf6] px-4 py-2.5 print:hidden">
        <Link
          href={`/admin/shipments/${shipment.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-[#217d3d]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isEn ? "Back to Shipment" : "Quay lại Hồ sơ CONT"}
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href={
              isEn
                ? `/admin/shipments/${shipment.id}/print-loading`
                : `/admin/shipments/${shipment.id}/print-loading-en`
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {isEn ? "Xem bản Nội bộ (VN + 3D)" : "Bản gửi Khách (EN · Không 3D)"}
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#196330]"
          >
            <Printer className="h-3.5 w-3.5" />
            {isEn ? "Print / Export A4 PDF" : "In / Xuất PDF A4 (2 trang)"}
          </button>
        </div>
      </div>

      {shipment.containers.map((cont) => {
        // Collect unique SKU columns with consistent color parity
        const skuMap = new Map<string, { colorHex: string; totalQty: number; totalKg: number }>();
        for (const row of cont.loadingRows) {
          for (const e of row.entries) {
            if (e.qty <= 0) continue;
            const prev = skuMap.get(e.skuLabel) || {
              colorHex: e.colorHex,
              totalQty: 0,
              totalKg: 0,
            };
            skuMap.set(e.skuLabel, {
              colorHex: e.colorHex || prev.colorHex,
              totalQty: prev.totalQty + e.qty,
              totalKg: prev.totalKg + e.qty * (e.unitNetWeightKg || 0),
            });
          }
        }
        const skuCols = Array.from(skuMap.entries());
        const grandQty = skuCols.reduce((s, [, v]) => s + v.totalQty, 0);
        const grandKg = skuCols.reduce((s, [, v]) => s + v.totalKg, 0);

        const beforePhotos = cont.photos.filter((p) => p.slotIndex >= 11 && p.slotIndex <= 20);
        const afterPhotos = cont.photos.filter((p) => p.slotIndex >= 1 && p.slotIndex <= 10);
        const cargoPhotos = cont.photos.filter((p) => p.slotIndex >= 101);

        return (
          <div key={cont.id} className="space-y-4">
            {/* ==================== PAGE 1 ==================== */}
            <section className="space-y-3 print:break-after-page">
              {/* Letterhead */}
              <div className="flex items-center justify-between border-b-2 border-[#217d3d] pb-2.5">
                <div className="flex items-center gap-3">
                  <img
                    src="/images/logo-vietargo.webp"
                    alt="VietArgo"
                    className="h-11 w-auto object-contain"
                  />
                  <div>
                    <div className="text-xs font-extrabold tracking-wide text-[#217d3d]">
                      VIET ARGO IMPORT EXPORT CO., LTD
                    </div>
                    <h1 className="text-base font-extrabold uppercase text-[#0d1b2a]">
                      {isEn
                        ? `CONTAINER LOADING REPORT — CONT #${cont.seqNo}`
                        : `BÁO CÁO ĐÓNG HÀNG CONTAINER #${cont.seqNo}`}
                    </h1>
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-600">
                  <div className="font-mono font-bold text-[#0d1b2a]">{shipment.code}</div>
                  <div>
                    {isEn ? "Date:" : "Ngày đóng:"}{" "}
                    <strong>
                      {cont.loadingDate
                        ? new Date(cont.loadingDate).toLocaleDateString(isEn ? "en-GB" : "vi-VN")
                        : "—"}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Trip Header Grid (Zero Pricing) */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-[#fffbf6] p-2.5 text-[11px] sm:grid-cols-4">
                <div>
                  <span className="text-slate-500">{isEn ? "Container #:" : "Số Cont:"}</span>{" "}
                  <strong className="font-mono">{cont.containerNumber || "—"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{isEn ? "Seal #:" : "Số Seal:"}</span>{" "}
                  <strong className="font-mono">{cont.sealNumber || "—"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{isEn ? "Type:" : "Loại Cont:"}</span>{" "}
                  <strong>{shipment.containerType}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{isEn ? "Route:" : "Tuyến:"}</span>{" "}
                  <strong>
                    {shipment.polPort || "HCM"} → {shipment.podPort || "POD"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">{isEn ? "Location:" : "Địa điểm:"}</span>{" "}
                  <strong>{shipment.loadingLocationName || "—"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{isEn ? "Truck Plate:" : "Biển số xe:"}</span>{" "}
                  <strong className="font-mono">{cont.truckPlate || "—"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{isEn ? "Driver:" : "Tài xế:"}</span>{" "}
                  <strong>
                    {cont.driverName || "—"}
                    {cont.driverPhone ? ` (${cont.driverPhone})` : ""}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">{isEn ? "Supervisor:" : "NV phụ trách:"}</span>{" "}
                  <strong>{cont.supervisorName || "—"}</strong>
                </div>
              </div>

              {/* Boss / Internal Report ONLY: Auto-Captured 3D Model at top of Page 1 */}
              {include3D && cont.loadingRows.length > 0 && (
                <ActualRowLoading3D
                  containerType={shipment.containerType}
                  charcoalNylonWrap={shipment.charcoalNylonWrap}
                  rows={cont.loadingRows}
                  autoPrintSnapshot
                />
              )}

              {/* Row-by-Row Tally Table (Hàng 1 -> Hàng N) */}
              <div>
                <h2 className="mb-1.5 text-xs font-extrabold uppercase text-[#217d3d]">
                  {isEn
                    ? "1. Row-by-Row Actual Loading Summary (Front Wall → Door End)"
                    : "1. Bảng Sản lượng Thực đóng theo từng Hàng (Đầu cont → Cửa cont)"}
                </h2>

                {cont.loadingRows.length > 0 && skuCols.length > 0 ? (
                  <table className="w-full border-collapse border border-slate-300 text-[11px]">
                    <thead>
                      <tr className="bg-[#217d3d] text-white">
                        <th className="border border-slate-300 px-2 py-1.5 text-center">
                          {isEn ? "Row" : "Hàng"}
                        </th>
                        {skuCols.map(([label, meta]) => (
                          <th
                            key={label}
                            className="border border-slate-300 px-2 py-1.5 text-right"
                            style={{ backgroundColor: meta.colorHex }}
                          >
                            {label}
                          </th>
                        ))}
                        <th className="border border-slate-300 px-2 py-1.5 text-right">
                          {isEn ? "Row Net (kg)" : "Tổng Net (kg)"}
                        </th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">
                          {isEn ? "Position Note" : "Ghi chú vị trí"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {cont.loadingRows.map((row) => {
                        const rowNetKg = row.entries.reduce(
                          (s, e) => s + e.qty * (e.unitNetWeightKg || 0),
                          0
                        );
                        return (
                          <tr key={row.rowIndex}>
                            <td className="border border-slate-300 px-2 py-1 text-center font-bold">
                              {isEn ? `Row ${row.rowIndex}` : `Hàng ${row.rowIndex}`}
                            </td>
                            {skuCols.map(([label]) => {
                              const matched = row.entries.filter((e) => e.skuLabel === label);
                              const q = matched.reduce((s, e) => s + e.qty, 0);
                              const hasTop = matched.some((e) => e.placement === "TOP_FILL");
                              return (
                                <td
                                  key={label}
                                  className="border border-slate-300 px-2 py-1 text-right font-mono"
                                >
                                  {q > 0 ? (
                                    <>
                                      <strong>{q.toLocaleString("en-US")}</strong>
                                      {hasTop && (
                                        <span className="ml-1 text-[9px] text-amber-700">
                                          ({isEn ? "top" : "trên"})
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                              );
                            })}
                            <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">
                              {Math.round(rowNetKg).toLocaleString("en-US")} kg
                            </td>
                            <td className="border border-slate-300 px-2 py-1 text-[10px] text-slate-600">
                              {row.positionNote || "—"}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-[#eef7f1] font-extrabold text-[#217d3d]">
                        <td className="border border-slate-300 px-2 py-1.5 text-center">
                          {isEn ? "TOTAL" : "TỔNG"}
                        </td>
                        {skuCols.map(([label, meta]) => (
                          <td
                            key={label}
                            className="border border-slate-300 px-2 py-1.5 text-right font-mono"
                          >
                            {meta.totalQty.toLocaleString("en-US")}
                          </td>
                        ))}
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                          {Math.round(grandKg).toLocaleString("en-US")} kg (
                          {(grandKg / 1000).toFixed(3)} MT)
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-[10px]">
                          {grandQty.toLocaleString("en-US")} {isEn ? "units" : "kiện"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  /* Fallback summary from ContainerLoadItem if row-by-row not filled yet */
                  <table className="w-full border-collapse border border-slate-300 text-[11px]">
                    <thead>
                      <tr className="bg-[#217d3d] text-white">
                        <th className="border border-slate-300 px-2 py-1.5 text-left">SKU</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-right">
                          {isEn ? "Actual Qty" : "Thực đóng"}
                        </th>
                        <th className="border border-slate-300 px-2 py-1.5 text-right">
                          {isEn ? "Net Weight (kg)" : "Tổng Net (kg)"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {cont.loadItems.map((li, i) => (
                        <tr key={i}>
                          <td className="border border-slate-300 px-2 py-1 font-semibold">
                            {li.skuLabel}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                            {li.actualQty.toLocaleString("en-US")}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                            {Math.round(li.totalNetWeightKg).toLocaleString("en-US")} kg
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            {/* ==================== PAGE 2: 2-STAGE 9:16 PHOTOS ==================== */}
            <section className="space-y-3 pt-2 print:break-after-page print:pt-0">
              <div className="flex items-center justify-between border-b border-[#217d3d] pb-1.5">
                <div className="text-xs font-extrabold uppercase text-[#217d3d]">
                  {isEn
                    ? `2. CONTAINER #${cont.seqNo} LOADING PHOTOS (${cont.containerNumber || "—"})`
                    : `2. HÌNH ẢNH ĐÓNG HÀNG CONTAINER #${cont.seqNo} (${cont.containerNumber || "—"})`}
                </div>
                <div className="font-mono text-[10px] text-slate-500">{shipment.code}</div>
              </div>

              {beforePhotos.length > 0 && (
                <div>
                  <div className="mb-1 text-[11px] font-bold text-slate-700">
                    {isEn ? "A. Before Loading" : "A. Trước khi đóng CONT"} ({beforePhotos.length})
                  </div>
                  <div className="grid grid-cols-3 gap-2 print:grid-cols-5">
                    {beforePhotos.map((p) => (
                      <div
                        key={p.slotIndex}
                        className="overflow-hidden rounded border border-slate-200 bg-slate-50"
                      >
                        <div className="aspect-[9/16] w-full overflow-hidden">
                          <img
                            src={p.url}
                            alt={p.caption || `Before ${p.slotIndex}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="truncate px-1 py-0.5 text-center text-[9px] font-semibold text-slate-700">
                          {p.caption || `#${p.slotIndex - 10}`}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {afterPhotos.length > 0 && (
                <div>
                  <div className="mb-1 text-[11px] font-bold text-slate-700">
                    {isEn ? "B. After Loading & Seal" : "B. Sau khi đóng CONT & Niêm phong"} ({afterPhotos.length})
                  </div>
                  <div className="grid grid-cols-3 gap-2 print:grid-cols-5">
                    {afterPhotos.map((p) => (
                      <div
                        key={p.slotIndex}
                        className="overflow-hidden rounded border border-slate-200 bg-slate-50"
                      >
                        <div className="aspect-[9/16] w-full overflow-hidden">
                          <img
                            src={p.url}
                            alt={p.caption || `After ${p.slotIndex}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="truncate px-1 py-0.5 text-center text-[9px] font-semibold text-slate-700">
                          {p.caption || `#${p.slotIndex}`}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {cargoPhotos.length > 0 && (
                <div>
                  <div className="mb-1 text-[11px] font-bold text-slate-700">
                    {isEn ? "C. Cargo Close-up Photos" : "C. Ảnh hàng hóa đóng vào CONT"}
                  </div>
                  <div className="grid grid-cols-4 gap-2 print:grid-cols-6">
                    {cargoPhotos.slice(0, 6).map((p) => (
                      <div
                        key={p.slotIndex}
                        className="overflow-hidden rounded border border-slate-200 bg-slate-50"
                      >
                        <div className="aspect-square w-full overflow-hidden">
                          <img
                            src={p.url}
                            alt={p.caption || "Cargo"}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        );
      })}
    </div>
  );
}
