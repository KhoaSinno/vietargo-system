import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildBuyerReportDTO } from "@/lib/report-builder";
import { PrintToolbar } from "@/components/admin/PrintToolbar";

function fmtDateVN(iso?: string | null): string {
  if (!iso) return "—";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return iso;
}

export default async function PrintBuyerReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();
  if (!session) redirect("/login");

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
    },
  });

  if (!shipment) {
    return <div className="p-8 text-sm text-red-700">Shipment not found.</div>;
  }

  const report = buildBuyerReportDTO({
    ...shipment,
    factoryCosts: [],
    packagingCosts: [],
    localCharges: [],
  });

  return (
    <div className="mx-auto max-w-4xl print:max-w-none">
      <PrintToolbar
        backHref={`/admin/shipments/${id}`}
        excelHref={`/api/admin/shipments/${id}/report/buyer?format=xlsx`}
        title={`Buyer Packing List · ${report.shipmentCode}`}
      />

      <article className="space-y-6 rounded-xl border border-[#e9e2d5] bg-white p-6 print:rounded-none print:border-0 print:p-0">
        <header className="flex items-center justify-between gap-4 border-b-2 border-[#217d3d] pb-4">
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
              <h1 className="mt-0.5 text-lg font-extrabold text-[#0d1b2a]">
                {report.reportTitle}
              </h1>
              <div className="text-[11px] text-slate-500">
                https://vietargo.com
              </div>
            </div>
          </div>
          <div className="shrink-0 space-y-0.5 text-right text-xs text-slate-600">
            <div>
              <strong>Buyer:</strong> {report.buyerName}
            </div>
            <div>
              <strong>Booking / B/L:</strong> {report.bookingNumber || "—"} /{" "}
              {report.billOfLading || "—"}
            </div>
            <div>
              <strong>Route:</strong> {report.polPort} → {report.podPort}
            </div>
            <div>
              <strong>ETD / ETA:</strong> {fmtDateVN(report.etd)} /{" "}
              {fmtDateVN(report.eta)}
            </div>
          </div>
        </header>

        <table className="w-full border-collapse border border-slate-300 text-xs sm:text-sm">
          <thead>
            <tr className="bg-[#217d3d] text-white">
              <th className="border border-slate-300 px-2.5 py-2 text-center">Cont #</th>
              <th className="border border-slate-300 px-2.5 py-2 text-left">Container / Seal</th>
              <th className="border border-slate-300 px-2.5 py-2 text-left">Product / SKU</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Quantity</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Unit Net (kg)</th>
              <th className="border border-slate-300 px-2.5 py-2 text-right">Total Net (kg)</th>
            </tr>
          </thead>
          <tbody>
            {report.containers.flatMap((c) =>
              c.items.map((item, idx) => (
                <tr key={`${c.seqNo}-${idx}`}>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-center font-bold">
                    {c.seqNo}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-mono text-xs">
                    {[c.containerNumber, c.sealNumber].filter(Boolean).join(" / ") || "—"}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                    {item.skuLabel}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-right">
                    {item.quantity.toLocaleString("en-US")}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-right">
                    {item.unitNetWeightKg}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1.5 text-right font-bold">
                    {item.totalNetWeightKg.toLocaleString("en-US")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#eef7f1] font-extrabold text-[#0d1b2a]">
              <td colSpan={3} className="border border-slate-300 px-2.5 py-2 text-right">
                GRAND TOTAL ({report.containerSummary})
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-right">
                {report.grandTotalQty.toLocaleString("en-US")}
              </td>
              <td className="border border-slate-300 px-2.5 py-2"></td>
              <td className="border border-slate-300 px-2.5 py-2 text-right">
                {report.grandTotalNetKg.toLocaleString("en-US")} kg
              </td>
            </tr>
          </tfoot>
        </table>
      </article>
    </div>
  );
}
