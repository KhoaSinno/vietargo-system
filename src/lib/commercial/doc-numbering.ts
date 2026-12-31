/**
 * Commercial Document Numbering Generator
 *
 * Conventions from VietArgo templates & ss.md:
 * - Export Quotation / PI / CI: `VIAG001/2026` (prefix VIAG + 3-digit seq + /YYYY)
 * - Export Sales Contract:      `SC2026.12.31` (or `SC2026.12.31-02` if multiple on same day)
 * - Domestic (`TN` = Trong nước):
 *   - SERVICE_BUY (Dịch vụ - Mua):   `TN-DV-M-001/2026`
 *   - GOODS_BUY (Hàng hóa - Mua):    `TN-HH-M-001/2026`
 *   - GOODS_SELL (Hàng hóa - Bán):   `TN-HH-B-001/2026`
 */

import type { CommercialDocType, DomesticCategory } from "@prisma/client";

export function formatExportDocNumber(
  docType: CommercialDocType,
  seqNo: number,
  issueDate: Date = new Date()
): string {
  const year = issueDate.getFullYear();
  if (docType === "SALES_CONTRACT") {
    const mm = String(issueDate.getMonth() + 1).padStart(2, "0");
    const dd = String(issueDate.getDate()).padStart(2, "0");
    const base = `SC${year}.${mm}.${dd}`;
    return seqNo > 1 ? `${base}-${String(seqNo).padStart(2, "0")}` : base;
  }
  const padded = String(Math.max(1, seqNo)).padStart(3, "0");
  return `VIAG${padded}/${year}`;
}

export function formatDomesticDocNumber(
  category: DomesticCategory,
  vietArgoSide: "SELLER" | "BUYER",
  seqNo: number,
  issueDate: Date = new Date()
): string {
  const year = issueDate.getFullYear();
  const padded = String(Math.max(1, seqNo)).padStart(3, "0");
  if (category === "SERVICE_BUY") {
    return `TN-DV-M-${padded}/${year}`;
  }
  const sideCode = vietArgoSide === "SELLER" ? "B" : "M";
  return `TN-HH-${sideCode}-${padded}/${year}`;
}

export function defaultDomesticSide(category: DomesticCategory): "SELLER" | "BUYER" {
  return category === "GOODS_SELL" ? "SELLER" : "BUYER";
}
