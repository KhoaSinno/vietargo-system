import type { SkuInput } from "./types";

export interface LclSummary {
  totalPackages: number;
  totalVolumeCbm: number;
  totalGrossWeightKg: number;
  totalGrossWeightMt: number;
  chargeableWm: number;
  billingBasis: "CBM" | "TON";
  estimated20FtFillPct: number;
  recommendSwitchToFcl20: boolean;
  advisoryMessage: string;
}

const CONT_20_VOLUME_CBM = 33.2; // Standard 20' DC internal volume (~33.2 m³)
const LCL_TO_FCL20_CBM_THRESHOLD = 14;
const LCL_TO_FCL20_MT_THRESHOLD = 14;

/**
 * Pure TypeScript LCL (Less than Container Load) cargo consolidation calculator.
 * Uses standard ocean freight W/M rule: Chargeable W/M = max(Total CBM, Gross Weight in Metric Tons).
 */
export function calculateLclSummary(items: SkuInput[]): LclSummary {
  let totalPackages = 0;
  let totalVolumeCbm = 0;
  let totalGrossWeightKg = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity || 0));
    if (qty <= 0) continue;
    const volPerUnitM3 =
      (Math.max(0, item.lengthMm) *
        Math.max(0, item.widthMm) *
        Math.max(0, item.heightMm)) /
      1_000_000_000;
    totalPackages += qty;
    totalVolumeCbm += volPerUnitM3 * qty;
    totalGrossWeightKg += Math.max(0, item.weightKg) * qty;
  }

  const totalGrossWeightMt = totalGrossWeightKg / 1000;
  const billingBasis: "CBM" | "TON" =
    totalVolumeCbm >= totalGrossWeightMt ? "CBM" : "TON";
  const chargeableWm = Math.max(totalVolumeCbm, totalGrossWeightMt);
  const estimated20FtFillPct = Math.min(
    100,
    (totalVolumeCbm / CONT_20_VOLUME_CBM) * 100,
  );
  const recommendSwitchToFcl20 =
    totalVolumeCbm >= LCL_TO_FCL20_CBM_THRESHOLD ||
    totalGrossWeightMt >= LCL_TO_FCL20_MT_THRESHOLD;

  const advisoryMessage = recommendSwitchToFcl20
    ? `Lô hàng đạt ${totalVolumeCbm.toFixed(2)} m³ / ${totalGrossWeightMt.toFixed(2)} tấn (≥ 14 CBM/MT) — nên chuyển sang đi nguyên cont 20' FCL để tối ưu cước và an toàn hàng hóa.`
    : `Phù hợp đi hàng lẻ LCL (ghép cont). Hãng tàu/Forwarder sẽ tính cước theo ${
        billingBasis === "CBM" ? "Thể tích (CBM)" : "Trọng lượng (Tấn)"
      }: ${chargeableWm.toFixed(2)} W/M.`;

  return {
    totalPackages,
    totalVolumeCbm,
    totalGrossWeightKg,
    totalGrossWeightMt,
    chargeableWm,
    billingBasis,
    estimated20FtFillPct,
    recommendSwitchToFcl20,
    advisoryMessage,
  };
}
