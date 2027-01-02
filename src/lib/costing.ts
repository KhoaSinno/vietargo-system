export type ChargeBasisType = "PER_SHIPMENT" | "PER_CONTAINER" | "PER_DAY" | "MANUAL";
export type CostGroupType =
  | "LOCAL_FOB"
  | "OCEAN_FREIGHT"
  | "INSURANCE_CIF"
  | "OTHER";
export type CurrencyType = "USD" | "VND";
export type CostTaxMode = "PERCENT" | "FIXED_AMOUNT";

export interface LocalChargeInputRow {
  id?: string;
  sortOrder: number;
  chargeName: string;
  costGroup: CostGroupType;
  chargeBasis: ChargeBasisType;
  unitLabel: string;
  quantity: number;
  rateAmount: number;
  currency: CurrencyType;
  taxMode?: CostTaxMode;
  vatPct: number;
  fixedVatAmount?: number;
  notes?: string | null;
}

export interface FactoryCostInputRow {
  id?: string;
  supplierId?: string | null;
  productName: string;
  category?: string | null;
  quantityKg: number;
  unitPrice: number;
  currency: CurrencyType;
  taxMode?: CostTaxMode;
  manualTax: number; // PERCENT (%) OR FIXED_AMOUNT (in row currency)
}

export interface PackagingCostInputRow {
  id?: string;
  packagingSkuId?: string | null;
  packagingType: string;
  quantity: number;
  unitPrice: number;
  currency: CurrencyType;
  taxMode?: CostTaxMode;
  manualTax: number; // PERCENT (%) OR FIXED_AMOUNT (in row currency)
}

export interface ComputedChargeRow extends LocalChargeInputRow {
  effectiveQty: number;
  netVnd: number;
  vatVnd: number;
  totalVnd: number;
}

export interface CostingSummary {
  fxRateUsed: number;
  charges: ComputedChargeRow[];
  chargesNetVnd: number;
  chargesVatVnd: number;
  chargesGrandTotalVnd: number;
  localFobChargesVnd: number;
  oceanFreightVnd: number;
  insuranceCifVnd: number;
  factoryTotalVnd: number;
  packagingTotalVnd: number;
  fobTotalVnd: number;
  fobTotalUsd: number;
  cfrTotalVnd: number;
  cfrTotalUsd: number;
  cifTotalVnd: number;
  cifTotalUsd: number;
  totalNetWeightMt: number;
  fobUsdPerMt: number | null;
  cfrUsdPerMt: number | null;
  cifUsdPerMt: number | null;
  sellingPriceUsd: number | null;
  estimatedProfitVnd: number | null;
  estimatedProfitUsd: number | null;
  fxVarianceVnd: number | null; // Actual Total - Estimated Total (when actualFxRate exists)
}

/**
 * Exact 17-row default template matching VietArgo's Excel sheet + Phase 10 re-grouping:
 * - Top Group (Ocean & Insurance — Blue): 1. O.F, 2. Insurance (CIF)
 * - FOB Group (Local FOB — Green): 3. THC -> 17. DHL waybill
 * - Green cells (PER_SHIPMENT): BILL, TELEX, C/O, Phyto, DHL waybill (fixed qty = 1 regardless of containerCount)
 */
export function createDefaultLocalChargesTemplate(
  polPort = "HCM",
  podPort = "POD",
  loadingLocation = "KHO - CÁT LÁI"
): LocalChargeInputRow[] {
  return [
    { sortOrder: 1, chargeName: `O.F ${polPort}-${podPort}`, costGroup: "OCEAN_FREIGHT", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 0, currency: "USD", taxMode: "PERCENT", vatPct: 0, fixedVatAmount: 0 },
    { sortOrder: 2, chargeName: "Insurance", costGroup: "INSURANCE_CIF", chargeBasis: "PER_SHIPMENT", unitLabel: "Lô", quantity: 1, rateAmount: 0, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 3, chargeName: "THC", costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 230, currency: "USD", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 4, chargeName: "BILL", costGroup: "LOCAL_FOB", chargeBasis: "PER_SHIPMENT", unitLabel: "Set", quantity: 1, rateAmount: 40, currency: "USD", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 5, chargeName: "SEAL", costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 10, currency: "USD", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 6, chargeName: "TELEX", costGroup: "LOCAL_FOB", chargeBasis: "PER_SHIPMENT", unitLabel: "Set", quantity: 1, rateAmount: 35, currency: "USD", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 7, chargeName: `Trucking (${loadingLocation})`, costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 11300000, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 8, chargeName: "BẠT", costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 7700000, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 9, chargeName: "Vanning", costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 1500000, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 10, chargeName: "Đi lại cho giám định", costGroup: "LOCAL_FOB", chargeBasis: "PER_DAY", unitLabel: "Ngày", quantity: 1, rateAmount: 1000000, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 11, chargeName: "TEM D-G", costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 200000, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 12, chargeName: "Nâng/Hạ", costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 4800000, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 13, chargeName: "Thông Quan", costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 1200000, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 14, chargeName: "C/O", costGroup: "LOCAL_FOB", chargeBasis: "PER_SHIPMENT", unitLabel: "Set", quantity: 1, rateAmount: 600000, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 15, chargeName: "Phyto", costGroup: "LOCAL_FOB", chargeBasis: "PER_SHIPMENT", unitLabel: "Set", quantity: 1, rateAmount: 0, currency: "VND", taxMode: "PERCENT", vatPct: 0, fixedVatAmount: 0 },
    { sortOrder: 16, chargeName: "Fumi", costGroup: "LOCAL_FOB", chargeBasis: "PER_CONTAINER", unitLabel: "Cont", quantity: 1, rateAmount: 0, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
    { sortOrder: 17, chargeName: "DHL waybill", costGroup: "LOCAL_FOB", chargeBasis: "PER_SHIPMENT", unitLabel: "Set", quantity: 1, rateAmount: 0, currency: "VND", taxMode: "PERCENT", vatPct: 8, fixedVatAmount: 0 },
  ];
}

function calcChargesAtRate(
  rows: LocalChargeInputRow[],
  containerCount: number,
  fxRate: number
): {
  charges: ComputedChargeRow[];
  chargesNetVnd: number;
  chargesVatVnd: number;
  chargesGrandTotalVnd: number;
  localFobChargesVnd: number;
  oceanFreightVnd: number;
  insuranceCifVnd: number;
} {
  const safeConts = Math.max(1, Math.floor(containerCount));
  let chargesNetVnd = 0;
  let chargesVatVnd = 0;
  let localFobChargesVnd = 0;
  let oceanFreightVnd = 0;
  let insuranceCifVnd = 0;

  const charges: ComputedChargeRow[] = rows.map((r) => {
    const effectiveQty =
      r.chargeBasis === "PER_SHIPMENT"
        ? 1
        : r.chargeBasis === "PER_CONTAINER"
          ? safeConts
          : Math.max(0, r.quantity);

    const netVnd =
      r.currency === "USD"
        ? Math.round(effectiveQty * r.rateAmount * fxRate)
        : Math.round(effectiveQty * r.rateAmount);

    const vatVnd =
      r.taxMode === "FIXED_AMOUNT"
        ? r.currency === "USD"
          ? Math.round(Math.max(0, r.fixedVatAmount || 0) * fxRate)
          : Math.round(Math.max(0, r.fixedVatAmount || 0))
        : Math.round(netVnd * (Math.max(0, r.vatPct) / 100));
    const totalVnd = netVnd + vatVnd;

    chargesNetVnd += netVnd;
    chargesVatVnd += vatVnd;

    if (r.costGroup === "OCEAN_FREIGHT") {
      oceanFreightVnd += totalVnd;
    } else if (r.costGroup === "INSURANCE_CIF") {
      insuranceCifVnd += totalVnd;
    } else {
      localFobChargesVnd += totalVnd;
    }

    return {
      ...r,
      effectiveQty,
      netVnd,
      vatVnd,
      totalVnd,
    };
  });

  return {
    charges,
    chargesNetVnd,
    chargesVatVnd,
    chargesGrandTotalVnd: chargesNetVnd + chargesVatVnd,
    localFobChargesVnd,
    oceanFreightVnd,
    insuranceCifVnd,
  };
}

export function calculateShipmentCosting(params: {
  containerCount: number;
  estimatedFxRate: number;
  actualFxRate?: number | null;
  hasPackagingCost: boolean;
  factoryCosts: FactoryCostInputRow[];
  packagingCosts: PackagingCostInputRow[];
  localCharges: LocalChargeInputRow[];
  totalNetWeightKg?: number;
  sellingIncoterm?: string;
  sellingPriceUsd?: number | null;
}): CostingSummary {
  const fxRateUsed =
    params.actualFxRate && params.actualFxRate > 0
      ? params.actualFxRate
      : Math.max(1, params.estimatedFxRate);

  const active = calcChargesAtRate(params.localCharges, params.containerCount, fxRateUsed);

  let factoryTotalVnd = 0;
  let factoryKgSum = 0;
  for (const fc of params.factoryCosts) {
    const base =
      fc.currency === "USD"
        ? Math.round(fc.quantityKg * fc.unitPrice * fxRateUsed)
        : Math.round(fc.quantityKg * fc.unitPrice);
    const taxVnd =
      fc.taxMode === "FIXED_AMOUNT"
        ? fc.currency === "USD"
          ? Math.round(Math.max(0, fc.manualTax || 0) * fxRateUsed)
          : Math.round(Math.max(0, fc.manualTax || 0))
        : Math.round(base * (Math.max(0, fc.manualTax || 0) / 100));
    factoryTotalVnd += base + taxVnd;
    factoryKgSum += fc.quantityKg;
  }

  let packagingTotalVnd = 0;
  if (params.hasPackagingCost) {
    for (const pk of params.packagingCosts) {
      const base =
        pk.currency === "USD"
          ? Math.round(pk.quantity * pk.unitPrice * fxRateUsed)
          : Math.round(pk.quantity * pk.unitPrice);
      const taxVnd =
        pk.taxMode === "FIXED_AMOUNT"
          ? pk.currency === "USD"
            ? Math.round(Math.max(0, pk.manualTax || 0) * fxRateUsed)
            : Math.round(Math.max(0, pk.manualTax || 0))
          : Math.round(base * (Math.max(0, pk.manualTax || 0) / 100));
      packagingTotalVnd += base + taxVnd;
    }
  }

  const fobTotalVnd = factoryTotalVnd + packagingTotalVnd + active.localFobChargesVnd;
  const cfrTotalVnd = fobTotalVnd + active.oceanFreightVnd;
  const cifTotalVnd = cfrTotalVnd + active.insuranceCifVnd;

  const fobTotalUsd = fobTotalVnd / fxRateUsed;
  const cfrTotalUsd = cfrTotalVnd / fxRateUsed;
  const cifTotalUsd = cifTotalVnd / fxRateUsed;

  const netKg = params.totalNetWeightKg && params.totalNetWeightKg > 0 ? params.totalNetWeightKg : factoryKgSum;
  const totalNetWeightMt = netKg / 1000;

  const fobUsdPerMt = totalNetWeightMt > 0 ? fobTotalUsd / totalNetWeightMt : null;
  const cfrUsdPerMt = totalNetWeightMt > 0 ? cfrTotalUsd / totalNetWeightMt : null;
  const cifUsdPerMt = totalNetWeightMt > 0 ? cifTotalUsd / totalNetWeightMt : null;

  // Profit calculation against contract sellingPriceUsd
  let estimatedProfitVnd: number | null = null;
  let estimatedProfitUsd: number | null = null;
  const sellingPriceUsd =
    params.sellingPriceUsd !== undefined && params.sellingPriceUsd !== null && params.sellingPriceUsd > 0
      ? params.sellingPriceUsd
      : null;

  if (sellingPriceUsd !== null) {
    const relevantCostVnd =
      params.sellingIncoterm === "CIF"
        ? cifTotalVnd
        : params.sellingIncoterm === "CFR"
          ? cfrTotalVnd
          : fobTotalVnd;
    const revenueVnd = Math.round(sellingPriceUsd * fxRateUsed);
    estimatedProfitVnd = revenueVnd - relevantCostVnd;
    estimatedProfitUsd = estimatedProfitVnd / fxRateUsed;
  }

  // Dual FX Snapshot variance (Actual vs Estimated)
  let fxVarianceVnd: number | null = null;
  if (params.actualFxRate && params.actualFxRate > 0 && params.estimatedFxRate > 0) {
    const est = calcChargesAtRate(
      params.localCharges,
      params.containerCount,
      params.estimatedFxRate
    );
    fxVarianceVnd = active.chargesGrandTotalVnd - est.chargesGrandTotalVnd;
  }

  return {
    fxRateUsed,
    charges: active.charges,
    chargesNetVnd: active.chargesNetVnd,
    chargesVatVnd: active.chargesVatVnd,
    chargesGrandTotalVnd: active.chargesGrandTotalVnd,
    localFobChargesVnd: active.localFobChargesVnd,
    oceanFreightVnd: active.oceanFreightVnd,
    insuranceCifVnd: active.insuranceCifVnd,
    factoryTotalVnd,
    packagingTotalVnd,
    fobTotalVnd,
    fobTotalUsd,
    cfrTotalVnd,
    cfrTotalUsd,
    cifTotalVnd,
    cifTotalUsd,
    totalNetWeightMt,
    fobUsdPerMt,
    cfrUsdPerMt,
    cifUsdPerMt,
    sellingPriceUsd,
    estimatedProfitVnd,
    estimatedProfitUsd,
    fxVarianceVnd,
  };
}
