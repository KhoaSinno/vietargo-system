import ExcelJS from "exceljs";
import type { BossReportDTO, BuyerReportDTO } from "./report-builder";

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/XLSX injection) on user-controlled text cells.
 */
export function sanitizeExcelCell(value: string): string {
  if (!value) return value;
  return FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
}

/**
 * Strips characters that could break or inject HTTP Content-Disposition headers.
 */
export function sanitizeFilenameSegment(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return clean || "report";
}

function safeRow(values: (string | number)[]): (string | number)[] {
  return values.map((v) => (typeof v === "string" ? sanitizeExcelCell(v) : v));
}

export async function generateBossExcelBuffer(report: BossReportDTO): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "VietArgo System";
  wb.created = new Date();

  // Sheet 1: Multi-Container Actual Yield Table (matching bảng báo cáo cho sếp.png)
  const ws = wb.addWorksheet("Bao_Cao_San_Luong");

  const headerRow1 = ws.addRow(safeRow([`VIET ARGO — ${report.reportTitle}`]));
  headerRow1.font = { bold: true, size: 14, color: { argb: "FF217D3D" } };

  ws.addRow(
    safeRow([
      `Khách hàng: ${report.buyerName}`,
      `Ngày đóng: ${report.loadingDate}`,
      `Địa điểm: ${report.loadingLocation}`,
      `Tuyến: ${report.polPort} → ${report.podPort}`,
      `Container: ${report.containerSummary}`,
    ])
  );
  ws.addRow([]);

  const tableHeaders = safeRow([
    "Hàng (Cont)",
    "Số Cont / Seal",
    ...report.skuColumns,
    ...report.skuColumns.map((c) => `Net Weight (${c}) [kg]`),
  ]);
  const hRow = ws.addRow(tableHeaders);
  hRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF217D3D" } };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  for (const r of report.rows) {
    const rowVals = safeRow([
      r.seqNo,
      [r.containerNumber, r.sealNumber].filter(Boolean).join(" / ") || "—",
      ...report.skuColumns.map((col) => r.quantitiesBySku[col] || 0),
      ...report.skuColumns.map((col) => Number((r.netWeightBySkuKg[col] || 0).toFixed(2))),
    ]);
    const dataRow = ws.addRow(rowVals);
    dataRow.eachCell((cell) => {
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });
  }

  const totalVals = [
    "TỔNG",
    `${report.rows.length} Cont`,
    ...report.skuColumns.map((col) => report.totals.quantitiesBySku[col] || 0),
    ...report.skuColumns.map((col) => Number((report.totals.netWeightBySkuKg[col] || 0).toFixed(2))),
  ];
  const totalRow = ws.addRow(totalVals);
  totalRow.font = { bold: true };
  totalRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF7F1" } };
    cell.border = {
      top: { style: "medium" },
      left: { style: "thin" },
      bottom: { style: "medium" },
      right: { style: "thin" },
    };
  });

  ws.columns.forEach((col) => {
    col.width = 20;
  });

  // Sheet 2: Financial Summary (FOB, CFR, CIF & Dual FX)
  const wsFin = wb.addWorksheet("Tong_Hop_Chi_Phi");
  wsFin.addRow(["Hạng mục", "Giá trị (VNĐ)", "Quy đổi (USD)", "Ghi chú"]).font = { bold: true };
  const f = report.financialSummary;
  wsFin.addRow(["Tỷ giá dự toán (GĐ 1)", f.estimatedFxRate, "", "Snapshot lúc khởi tạo"]);
  wsFin.addRow(["Tỷ giá thực xuất (GĐ 2)", f.actualFxRate ?? "Chưa chốt", "", ""]);
  wsFin.addRow(["Tổng Giá xưởng", f.factoryTotalVnd, Number((f.factoryTotalVnd / f.fxRateUsed).toFixed(2)), ""]);
  wsFin.addRow(["Tổng Giá bao bì", f.packagingTotalVnd, Number((f.packagingTotalVnd / f.fxRateUsed).toFixed(2)), ""]);
  wsFin.addRow(["Chi phí nội địa (FOB)", f.localFobChargesVnd, Number((f.localFobChargesVnd / f.fxRateUsed).toFixed(2)), ""]);
  wsFin.addRow(["GIÁ FOB", f.fobTotalVnd, Number(f.fobTotalUsd.toFixed(2)), f.fobUsdPerMt ? `$${f.fobUsdPerMt.toFixed(2)}/MT` : ""]).font = { bold: true };
  wsFin.addRow(["Cước biển (O.F)", f.oceanFreightVnd, Number((f.oceanFreightVnd / f.fxRateUsed).toFixed(2)), "VAT 0%"]);
  wsFin.addRow(["GIÁ CFR", f.cfrTotalVnd, Number(f.cfrTotalUsd.toFixed(2)), f.cfrUsdPerMt ? `$${f.cfrUsdPerMt.toFixed(2)}/MT` : ""]).font = { bold: true };
  wsFin.addRow(["Bảo hiểm (CIF)", f.insuranceCifVnd, Number((f.insuranceCifVnd / f.fxRateUsed).toFixed(2)), ""]);
  wsFin.addRow(["GIÁ CIF", f.cifTotalVnd, Number(f.cifTotalUsd.toFixed(2)), ""]).font = { bold: true };
  if (f.sellingPriceUsd !== null) {
    wsFin.addRow([`Giá bán (${f.sellingIncoterm})`, Math.round(f.sellingPriceUsd * f.fxRateUsed), f.sellingPriceUsd, ""]);
  }
  if (f.estimatedProfitUsd !== null) {
    wsFin.addRow(["Lãi gộp ước tính", Math.round(f.estimatedProfitUsd * f.fxRateUsed), Number(f.estimatedProfitUsd.toFixed(2)), ""]).font = { bold: true };
  }
  wsFin.columns.forEach((col) => {
    col.width = 26;
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function generateBuyerExcelBuffer(report: BuyerReportDTO): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "VietArgo Export";
  wb.created = new Date();

  const ws = wb.addWorksheet("Packing_List");
  const titleRow = ws.addRow(safeRow([`VIET ARGO — ${report.reportTitle}`]));
  titleRow.font = { bold: true, size: 14, color: { argb: "FF217D3D" } };

  ws.addRow(safeRow([`Buyer: ${report.buyerName}`, `Container: ${report.containerSummary}`]));
  ws.addRow(
    safeRow([
      `Shipping Line: ${report.shippingLineName}`,
      `Booking: ${report.bookingNumber || "—"}`,
      `B/L: ${report.billOfLading || "—"}`,
      `Route: ${report.polPort} -> ${report.podPort}`,
    ])
  );
  ws.addRow([]);

  const hRow = ws.addRow([
    "Cont #",
    "Container No.",
    "Seal No.",
    "Product / SKU",
    "Quantity",
    "Unit Net Wt (kg)",
    "Total Net Wt (kg)",
  ]);
  hRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF217D3D" } };
  });

  for (const c of report.containers) {
    for (const item of c.items) {
      ws.addRow(
        safeRow([
          c.seqNo,
          c.containerNumber || "—",
          c.sealNumber || "—",
          item.skuLabel,
          item.quantity,
          item.unitNetWeightKg,
          item.totalNetWeightKg,
        ])
      );
    }
  }

  ws.addRow([]);
  const sumRow = ws.addRow([
    "TOTAL",
    "",
    "",
    "",
    report.grandTotalQty,
    "",
    report.grandTotalNetKg,
  ]);
  sumRow.font = { bold: true };

  ws.columns.forEach((col) => {
    col.width = 20;
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
