import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { buildBossReportDTO } from "@/lib/report-builder";
import { PrintToolbar } from "@/components/admin/PrintToolbar";

function fmtVnd(n: number) {
  return Math.round(n).toLocaleString("vi-VN");
}

function fmtUsd(n: number) {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
    return <div className="p-8 text-sm text-red-700">Không tìm thấy hồ sơ CONT.</div>;
  }

  const report = buildBossReportDTO(shipment);
  const f = report.financialSummary;

  return (
    <div className="mx-auto max-w-5xl">
      <PrintToolbar
        backHref={`/admin/shipments/${id}`}
        excelHref={`/api/admin/shipments/${id}/report/boss?format=xlsx`}
        title={`Báo cáo Sếp · ${report.shipmentCode}`}
      />

      {/* PAGE 1: Header + Multi-Container Yield Table + Financial Summary */}
      <article className="space-y-6 rounded-xl border border-[#e9e2d5] bg-white p-6 print:border-0 print:p-0">
        <header className="flex items-start justify-between border-b-2 border-[#217d3d] pb-4">
          <div>
            <div className="text-xl font-extrabold tracking-tight text-[#217d3d]">
              VIET ARGO — IMPORT · EXPORT · LOGISTICS
            </div>
            <h1 className="mt-1 text-lg font-bold text-[#0d1b2a]">{report.reportTitle}</h1>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div>
              <strong>Ngày đóng:</strong> {report.loadingDate}
            </div>
            <div>
              <strong>Địa điểm:</strong> {report.loadingLocation}
            </div>
            <div>
              <strong>Tuyến:</strong> {report.polPort} → {report.podPort}
            </div>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#fffbf6] p-3 text-xs sm:grid-cols-4">
          <div>
            <span className="text-slate-500">Khách hàng:</span>{" "}
            <strong className="text-[#0d1b2a]">{report.buyerName}</strong>
          </div>
          <div>
            <span className="text-slate-500">Container:</span>{" "}
            <strong className="text-[#0d1b2a]">{report.containerSummary}</strong>
          </div>
          <div>
            <span className="text-slate-500">Hãng tàu:</span>{" "}
            <strong className="text-[#0d1b2a]">{report.shippingLineName}</strong>
          </div>
          <div>
            <span className="text-slate-500">Tỷ giá áp dụng:</span>{" "}
            <strong className="text-[#217d3d]">{fmtVnd(f.fxRateUsed)} VNĐ/USD</strong>
          </div>
        </div>

        {/* Multi-Container Net Weight Table matching bảng báo cáo cho sếp.png */}
        <div>
          <h2 className="mb-2 text-sm font-bold text-[#0d1b2a]">
            1. Bảng sản lượng thực đóng theo từng Container
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-[#217d3d] text-white">
                  <th className="border border-slate-300 px-2 py-2 text-center">Hàng</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">Số Cont / Seal</th>
                  {report.skuColumns.map((col) => (
                    <th key={`q-${col}`} className="border border-slate-300 px-2 py-2 text-right">
                      {col}
                    </th>
                  ))}
                  {report.skuColumns.map((col) => (
                    <th key={`w-${col}`} className="border border-slate-300 px-2 py-2 text-right">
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
                      {[r.containerNumber, r.sealNumber].filter(Boolean).join(" / ") || "—"}
                    </td>
                    {report.skuColumns.map((col) => (
                      <td key={`rq-${col}`} className="border border-slate-300 px-2 py-1.5 text-right">
                        {r.quantitiesBySku[col] || ""}
                      </td>
                    ))}
                    {report.skuColumns.map((col) => (
                      <td key={`rw-${col}`} className="border border-slate-300 px-2 py-1.5 text-right">
                        {r.netWeightBySkuKg[col] ? `${fmtVnd(r.netWeightBySkuKg[col])} kg` : ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#eef7f1] font-extrabold text-[#0d1b2a]">
                  <td colSpan={2} className="border border-slate-300 px-2 py-2 text-center">
                    TỔNG ({report.rows.length} CONT)
                  </td>
                  {report.skuColumns.map((col) => (
                    <td key={`tq-${col}`} className="border border-slate-300 px-2 py-2 text-right">
                      {fmtVnd(report.totals.quantitiesBySku[col] || 0)}
                    </td>
                  ))}
                  {report.skuColumns.map((col) => (
                    <td key={`tw-${col}`} className="border border-slate-300 px-2 py-2 text-right">
                      {fmtVnd(report.totals.netWeightBySkuKg[col] || 0)} kg
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Financial Summary */}
        <div>
          <h2 className="mb-2 text-sm font-bold text-[#0d1b2a]">
            2. Tổng hợp Chi phí Xuất khẩu (FOB / CFR / CIF)
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">Giá xưởng + Bao bì</div>
              <div className="text-sm font-extrabold text-[#0d1b2a]">
                {fmtVnd(f.factoryTotalVnd + f.packagingTotalVnd)} VNĐ
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">Chi phí nội địa (FOB)</div>
              <div className="text-sm font-extrabold text-[#0d1b2a]">
                {fmtVnd(f.localFobChargesVnd)} VNĐ
              </div>
            </div>
            <div className="rounded-lg border-2 border-[#217d3d] bg-[#eef7f1] p-3">
              <div className="text-[11px] font-bold text-[#217d3d]">GIÁ FOB</div>
              <div className="text-sm font-extrabold text-[#0d1b2a]">
                {fmtVnd(f.fobTotalVnd)} VNĐ
              </div>
              <div className="text-[11px] font-semibold text-[#217d3d]">
                ${fmtUsd(f.fobTotalUsd)}
                {f.fobUsdPerMt ? ` ($${fmtUsd(f.fobUsdPerMt)}/MT)` : ""}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">GIÁ CFR (FOB + O.F)</div>
              <div className="text-sm font-extrabold text-[#0d1b2a]">
                {fmtVnd(f.cfrTotalVnd)} VNĐ
              </div>
              <div className="text-[11px] text-slate-600">${fmtUsd(f.cfrTotalUsd)}</div>
            </div>
          </div>
        </div>
      </article>

      {/* PAGE 2+: 6 Loading Photos per Container */}
      {report.rows.map((r) => (
        <section
          key={`photos-${r.seqNo}`}
          className="mt-6 break-before-page rounded-xl border border-[#e9e2d5] bg-white p-6 print:mt-0 print:border-0 print:p-0"
        >
          <header className="mb-4 flex items-center justify-between border-b-2 border-[#217d3d] pb-2">
            <div>
              <div className="text-sm font-extrabold text-[#217d3d]">
                VIET ARGO — HÌNH ẢNH ĐÓNG CONTAINER #{r.seqNo}
              </div>
              <div className="text-xs text-slate-600">
                Lô: {report.shipmentCode} · Số Cont: {r.containerNumber || "—"} · Seal:{" "}
                {r.sealNumber || "—"}
              </div>
            </div>
            <div className="text-right text-xs text-slate-500">
              {r.loadingDate || report.loadingDate} · {report.loadingLocation}
            </div>
          </header>

          {r.photos.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-xs text-slate-400">
              Chưa có hình ảnh đóng hàng cho Container #{r.seqNo}.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {r.photos.map((ph) => (
                <figure key={ph.slotIndex} className="overflow-hidden rounded-lg border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ph.url}
                    alt={ph.caption}
                    className="h-48 w-full object-cover"
                  />
                  <figcaption className="bg-stone-50 px-2.5 py-1.5 text-center text-xs font-semibold text-[#0d1b2a]">
                    {ph.caption}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
