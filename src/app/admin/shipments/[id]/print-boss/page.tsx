import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { buildBossReportDTO } from "@/lib/report-builder";
import { PrintToolbar } from "@/components/admin/PrintToolbar";
import { BossPhotoGallery } from "@/components/admin/BossPhotoGallery";

function fmtVnd(n: number) {
  return Math.round(n).toLocaleString("vi-VN");
}

function fmtUsd(n: number) {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDateVN(iso?: string | null): string {
  if (!iso) return "—";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return iso;
}

export default async function PrintBossReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();
  if (!session) redirect("/login");
  if (!hasPermission(session.role, "report:boss")) redirect("/admin");

  const { id } = await params;
  const shipment = await prisma.shipment.findUnique({
    where: { id },
    include: {
      shippingLine: true,
      loadingLocation: true,
      containers: {
        orderBy: { seqNo: "asc" },
        include: {
          loadItems: true,
          photos: { orderBy: { slotIndex: "asc" } },
        },
      },
      factoryCosts: true,
      packagingCosts: true,
      localCharges: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!shipment) {
    return (
      <div className="p-8 text-sm text-red-700">
        Không tìm thấy hồ sơ CONT.
      </div>
    );
  }

  const report = buildBossReportDTO(shipment);
  const f = report.financialSummary;

  return (
    <div className="mx-auto max-w-5xl print:max-w-none">
      <PrintToolbar
        backHref={`/admin/shipments/${id}`}
        excelHref={`/api/admin/shipments/${id}/report/boss?format=xlsx`}
        title={`Báo cáo Sếp · ${report.shipmentCode}`}
      />

      {/* PAGE 1: Executive Letterhead + Multi-Container Yield Table + Financial Summary */}
      <article className="space-y-5 rounded-xl border border-[#e9e2d5] bg-white p-6 print:space-y-4 print:rounded-none print:border-0 print:p-0">
        {/* Official VietArgo A4 Header with Logo */}
        <header className="flex items-center justify-between gap-4 border-b-2 border-[#217d3d] pb-3.5">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-vietargo.webp"
              alt="VietArgo Logo"
              className="h-14 w-auto shrink-0 object-contain print:h-12"
            />
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#217d3d]">
                VIET ARGO CO., LTD · IMPORT · EXPORT · LOGISTICS
              </div>
              <h1 className="mt-0.5 text-base font-extrabold text-[#0d1b2a] sm:text-lg">
                {report.reportTitle}
              </h1>
              <div className="text-[11px] text-slate-500">
                Website: vietargo.com · Hệ thống quản trị xuất khẩu VietArgo
              </div>
            </div>
          </div>
          <div className="shrink-0 space-y-0.5 text-right text-xs text-slate-600">
            <div>
              <strong>Ngày đóng:</strong> {fmtDateVN(report.loadingDate)}
            </div>
            <div>
              <strong>Địa điểm:</strong> {report.loadingLocation}
            </div>
            <div>
              <strong>Tuyến:</strong> {report.polPort} → {report.podPort}
            </div>
          </div>
        </header>

        {/* Shipment Key Metadata Strip */}
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#e9e2d5] bg-[#fffbf6] p-3 text-xs sm:grid-cols-4 print:grid-cols-4">
          <div>
            <div className="text-[11px] text-slate-500">Khách hàng</div>
            <div className="mt-0.5 font-bold text-[#0d1b2a]">
              {report.buyerName}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Container</div>
            <div className="mt-0.5 font-bold text-[#0d1b2a]">
              {report.containerSummary}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Hãng tàu</div>
            <div className="mt-0.5 font-bold text-[#0d1b2a]">
              {report.shippingLineName}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Tỷ giá áp dụng</div>
            <div className="mt-0.5 font-extrabold text-[#217d3d]">
              {fmtVnd(f.fxRateUsed)} VNĐ/USD
            </div>
          </div>
        </div>

        {/* Multi-Container Net Weight Table matching bảng báo cáo cho sếp.png */}
        <div className="print-avoid-break">
          <h2 className="mb-2 text-sm font-extrabold text-[#0d1b2a]">
            1. Bảng sản lượng thực đóng theo từng Container
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-[#217d3d] text-white">
                  <th className="border border-slate-300 px-2 py-2 text-center">
                    Cont
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-left">
                    Số Cont / Seal
                  </th>
                  {report.skuColumns.map((col) => (
                    <th
                      key={`q-${col}`}
                      className="border border-slate-300 px-2 py-2 text-right"
                    >
                      {col}
                    </th>
                  ))}
                  {report.skuColumns.map((col) => (
                    <th
                      key={`w-${col}`}
                      className="border border-slate-300 px-2 py-2 text-right"
                    >
                      Net Weight ({col})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.seqNo}>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                      {r.seqNo}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono">
                      {[r.containerNumber, r.sealNumber]
                        .filter(Boolean)
                        .join(" / ") || "—"}
                    </td>
                    {report.skuColumns.map((col) => (
                      <td
                        key={`rq-${col}`}
                        className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums"
                      >
                        {r.quantitiesBySku[col]
                          ? fmtVnd(r.quantitiesBySku[col])
                          : ""}
                      </td>
                    ))}
                    {report.skuColumns.map((col) => (
                      <td
                        key={`rw-${col}`}
                        className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums"
                      >
                        {r.netWeightBySkuKg[col]
                          ? `${fmtVnd(r.netWeightBySkuKg[col])} kg`
                          : ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#eef7f1] font-extrabold text-[#0d1b2a]">
                  <td
                    colSpan={2}
                    className="border border-slate-300 px-2 py-2 text-center"
                  >
                    TỔNG ({report.rows.length} CONT)
                  </td>
                  {report.skuColumns.map((col) => (
                    <td
                      key={`tq-${col}`}
                      className="border border-slate-300 px-2 py-2 text-right font-mono tabular-nums"
                    >
                      {fmtVnd(report.totals.quantitiesBySku[col] || 0)}
                    </td>
                  ))}
                  {report.skuColumns.map((col) => (
                    <td
                      key={`tw-${col}`}
                      className="border border-slate-300 px-2 py-2 text-right font-mono tabular-nums"
                    >
                      {fmtVnd(report.totals.netWeightBySkuKg[col] || 0)} kg
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Financial Summary (Full FOB / CFR / CIF Parity) */}
        <div className="print-avoid-break">
          <h2 className="mb-2 text-sm font-extrabold text-[#0d1b2a]">
            2. Tổng hợp Chi phí Xuất khẩu (FOB / CFR / CIF)
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 print:grid-cols-5">
            <div className="rounded-lg border border-slate-200 p-2.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Giá xưởng + Bao bì
              </div>
              <div className="mt-0.5 font-mono text-xs font-extrabold tabular-nums text-[#0d1b2a] sm:text-sm">
                {fmtVnd(f.factoryTotalVnd + f.packagingTotalVnd)} ₫
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Chi phí nội địa (FOB)
              </div>
              <div className="mt-0.5 font-mono text-xs font-extrabold tabular-nums text-[#0d1b2a] sm:text-sm">
                {fmtVnd(f.localFobChargesVnd)} ₫
              </div>
            </div>
            <div
              className={`rounded-lg p-2.5 ${
                f.sellingIncoterm === "FOB"
                  ? "border-2 border-[#217d3d] bg-[#eef7f1]"
                  : "border border-slate-200"
              }`}
            >
              <div
                className={`text-[11px] font-extrabold ${
                  f.sellingIncoterm === "FOB" ? "text-[#217d3d]" : "text-slate-500"
                }`}
              >
                GIÁ FOB
              </div>
              <div className="mt-0.5 font-mono text-xs font-extrabold tabular-nums text-[#0d1b2a] sm:text-sm">
                {fmtVnd(f.fobTotalVnd)} ₫
              </div>
              <div className="text-[10px] font-semibold text-[#217d3d]">
                ${fmtUsd(f.fobTotalUsd)}
                {f.fobUsdPerMt ? ` ($${fmtUsd(f.fobUsdPerMt)}/MT)` : ""}
              </div>
            </div>
            <div
              className={`rounded-lg p-2.5 ${
                f.sellingIncoterm === "CFR"
                  ? "border-2 border-[#217d3d] bg-[#eef7f1]"
                  : "border border-slate-200"
              }`}
            >
              <div
                className={`text-[11px] font-extrabold ${
                  f.sellingIncoterm === "CFR" ? "text-[#217d3d]" : "text-slate-500"
                }`}
              >
                GIÁ CFR (FOB + O.F)
              </div>
              <div className="mt-0.5 font-mono text-xs font-extrabold tabular-nums text-[#0d1b2a] sm:text-sm">
                {fmtVnd(f.cfrTotalVnd)} ₫
              </div>
              <div className="text-[10px] font-semibold text-slate-600">
                ${fmtUsd(f.cfrTotalUsd)}
                {f.cfrUsdPerMt ? ` ($${fmtUsd(f.cfrUsdPerMt)}/MT)` : ""}
              </div>
            </div>
            <div
              className={`rounded-lg p-2.5 ${
                f.sellingIncoterm === "CIF"
                  ? "border-2 border-[#217d3d] bg-[#eef7f1]"
                  : "border border-slate-200"
              }`}
            >
              <div
                className={`text-[11px] font-extrabold ${
                  f.sellingIncoterm === "CIF" ? "text-[#217d3d]" : "text-slate-500"
                }`}
              >
                GIÁ CIF (CFR + BH)
              </div>
              <div className="mt-0.5 font-mono text-xs font-extrabold tabular-nums text-[#0d1b2a] sm:text-sm">
                {fmtVnd(f.cifTotalVnd)} ₫
              </div>
              <div className="text-[10px] font-semibold text-slate-600">
                ${fmtUsd(f.cifTotalUsd)}
                {f.cifUsdPerMt ? ` ($${fmtUsd(f.cifUsdPerMt)}/MT)` : ""}
              </div>
            </div>
          </div>

          {f.estimatedProfitUsd !== null && f.sellingPriceUsd !== null && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#cbe3d4] bg-[#eef7f1]/70 px-3.5 py-2.5 text-xs">
              <div>
                <span className="text-slate-600">
                  Giá bán hợp đồng ({f.sellingIncoterm}):
                </span>{" "}
                <strong className="font-mono text-[#0d1b2a]">
                  ${fmtUsd(f.sellingPriceUsd)}
                </strong>
              </div>
              <div>
                <span className="text-slate-600">
                  Lãi gộp ước tính ({f.sellingIncoterm}):
                </span>{" "}
                <strong
                  className={`font-mono text-sm ${
                    f.estimatedProfitUsd >= 0
                      ? "text-[#217d3d]"
                      : "text-red-700"
                  }`}
                >
                  {f.estimatedProfitUsd >= 0 ? "+" : ""}
                  {fmtVnd(f.estimatedProfitUsd * f.fxRateUsed)} VNĐ (
                  {f.estimatedProfitUsd >= 0 ? "+" : ""}$
                  {fmtUsd(f.estimatedProfitUsd)})
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* Executive Sign-off Strip (Visible neatly on Page 1 A4) */}
        <footer className="print-avoid-break grid grid-cols-2 gap-8 border-t border-slate-200 pt-5 text-center text-xs text-slate-600">
          <div>
            <div className="font-bold text-[#0d1b2a]">Người lập báo cáo</div>
            <div className="text-[11px] italic text-slate-400">
              (Ký &amp; ghi rõ họ tên)
            </div>
            <div className="h-14" />
            <div className="font-semibold text-[#0d1b2a]">
              {session.fullName}
            </div>
          </div>
          <div>
            <div className="font-bold text-[#0d1b2a]">Ban Giám đốc duyệt</div>
            <div className="text-[11px] italic text-slate-400">
              (Ký &amp; đóng dấu)
            </div>
            <div className="h-14" />
            <div className="font-semibold text-[#0d1b2a]">
              VIET ARGO CO., LTD
            </div>
          </div>
        </footer>
      </article>

      {/* PAGE 2+: Dedicated A4 Page per Container (Logo Header + 2×3 Grid = 6 Crisp Photos) */}
      {report.rows.map((r) => (
        <section
          key={`photos-${r.seqNo}`}
          className="print-page-break mt-6 rounded-xl border border-[#e9e2d5] bg-white p-6 print:mt-0 print:rounded-none print:border-0 print:p-0"
        >
          <header className="mb-4 flex items-center justify-between gap-3 border-b-2 border-[#217d3d] pb-3">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo-vietargo.webp"
                alt="VietArgo Logo"
                className="h-11 w-auto shrink-0 object-contain"
              />
              <div>
                <div className="text-sm font-extrabold text-[#217d3d]">
                  VIET ARGO — HÌNH ẢNH ĐÓNG CONTAINER #{r.seqNo}
                </div>
                <div className="text-xs text-slate-600">
                  Lô: <strong>{report.shipmentCode}</strong> · Số Cont:{" "}
                  <strong className="font-mono">
                    {r.containerNumber || "—"}
                  </strong>{" "}
                  · Seal:{" "}
                  <strong className="font-mono">{r.sealNumber || "—"}</strong>
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right text-xs text-slate-500">
              <div className="font-semibold text-[#0d1b2a]">
                {fmtDateVN(r.loadingDate || report.loadingDate)}
              </div>
              <div>{report.loadingLocation}</div>
            </div>
          </header>

          {r.photos.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-xs text-slate-400">
              Chưa có hình ảnh đóng hàng cho Container #{r.seqNo}.
            </div>
          ) : (
            <BossPhotoGallery photos={r.photos} />
          )}

          {r.cargoPhotos.length > 0 && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-[#217d3d]">
                Ảnh hàng hóa chụp lúc đóng hàng ({r.cargoPhotos.length} ảnh)
              </h3>
              <BossPhotoGallery photos={r.cargoPhotos} />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
