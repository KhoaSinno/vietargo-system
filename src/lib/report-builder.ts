import { calculateShipmentCosting } from "./costing";
import { resolveMediaUrl } from "./storage";

export interface BossReportContainerRow {
  seqNo: number;
  containerNumber: string | null;
  sealNumber: string | null;
  loadingDate: string | null;
  quantitiesBySku: Record<string, number>;
  netWeightBySkuKg: Record<string, number>;
  photos: { slotIndex: number; caption: string; url: string }[];
  cargoPhotos: { slotIndex: number; caption: string; url: string }[];
}

export interface BossReportDTO {
  reportTitle: string;
  shipmentCode: string;
  buyerName: string;
  loadingDate: string;
  loadingLocation: string;
  polPort: string;
  podPort: string;
  shippingLineName: string;
  containerSummary: string;
  skuColumns: string[];
  rows: BossReportContainerRow[];
  totals: {
    quantitiesBySku: Record<string, number>;
    netWeightBySkuKg: Record<string, number>;
    grandTotalQty: number;
    grandTotalNetKg: number;
  };
  financialSummary: {
    estimatedFxRate: number;
    actualFxRate: number | null;
    fxRateUsed: number;
    factoryTotalVnd: number;
    packagingTotalVnd: number;
    localFobChargesVnd: number;
    oceanFreightVnd: number;
    insuranceCifVnd: number;
    fobTotalVnd: number;
    fobTotalUsd: number;
    cfrTotalVnd: number;
    cfrTotalUsd: number;
    cifTotalVnd: number;
    cifTotalUsd: number;
    fobUsdPerMt: number | null;
    cfrUsdPerMt: number | null;
    cifUsdPerMt: number | null;
    sellingIncoterm: string;
    sellingPriceUsd: number | null;
    estimatedProfitUsd: number | null;
    fxVarianceVnd: number | null;
  };
}

export interface BuyerReportDTO {
  reportTitle: string;
  shipmentCode: string;
  buyerName: string;
  bookingNumber: string | null;
  billOfLading: string | null;
  shippingLineName: string;
  polPort: string;
  podPort: string;
  etd: string | null;
  eta: string | null;
  containerSummary: string;
  containers: {
    seqNo: number;
    containerNumber: string | null;
    sealNumber: string | null;
    loadingDate: string | null;
    items: {
      skuLabel: string;
      quantity: number;
      unitNetWeightKg: number;
      totalNetWeightKg: number;
    }[];
  }[];
  skuTotals: {
    skuLabel: string;
    totalQty: number;
    totalNetWeightKg: number;
  }[];
  grandTotalQty: number;
  grandTotalNetKg: number;
}

export interface ShipmentRecordForReport {
  code: string;
  buyerName: string;
  containerCount: number;
  containerType: string;
  bookingNumber: string | null;
  billOfLading: string | null;
  polPort: string | null;
  podPort: string | null;
  etd: Date | null;
  eta: Date | null;
  estimatedFxRate: { toString(): string } | number;
  actualFxRate: { toString(): string } | number | null;
  hasPackagingCost: boolean;
  sellingIncoterm: string;
  sellingPriceUsd: { toString(): string } | number | null;
  shippingLine: { name: string } | null;
  loadingLocation: { name: string } | null;
  containers: {
    seqNo: number;
    containerNumber: string | null;
    sealNumber: string | null;
    loadingDate: Date | null;
    loadItems: {
      skuLabel: string;
      plannedQty: number;
      actualQty: number;
      unitNetWeightKg: { toString(): string } | number;
      totalNetWeightKg: { toString(): string } | number;
    }[];
    photos: {
      slotIndex: number;
      caption: string | null;
      storageKey: string;
    }[];
  }[];
  factoryCosts: {
    productName: string;
    category: string | null;
    quantityKg: { toString(): string } | number;
    unitPrice: { toString(): string } | number;
    currency: "USD" | "VND";
    manualTax: { toString(): string } | number;
  }[];
  packagingCosts: {
    packagingType: string;
    quantity: number;
    unitPrice: { toString(): string } | number;
    currency: "USD" | "VND";
    manualTax: { toString(): string } | number;
  }[];
  localCharges: {
    sortOrder: number;
    chargeName: string;
    costGroup: string;
    chargeBasis: "PER_SHIPMENT" | "PER_CONTAINER" | "PER_DAY" | "MANUAL";
    unitLabel: string;
    quantity: { toString(): string } | number;
    rateAmount: { toString(): string } | number;
    currency: "USD" | "VND";
    vatPct: { toString(): string } | number;
    notes: string | null;
  }[];
}

function num(v: { toString(): string } | number | null | undefined): number {
  if (v === null || v === undefined) return 0;
  return typeof v === "number" ? v : parseFloat(v.toString()) || 0;
}

function fmtDate(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

export function buildBossReportDTO(s: ShipmentRecordForReport): BossReportDTO {
  const skuSet = new Set<string>();
  for (const c of s.containers) {
    for (const li of c.loadItems) {
      skuSet.add(li.skuLabel);
    }
  }
  const skuColumns = Array.from(skuSet);
  if (skuColumns.length === 0) skuColumns.push("Loại 1");

  const totalQtyBySku: Record<string, number> = {};
  const totalNetBySku: Record<string, number> = {};
  for (const col of skuColumns) {
    totalQtyBySku[col] = 0;
    totalNetBySku[col] = 0;
  }

  let grandTotalQty = 0;
  let grandTotalNetKg = 0;

  const rows: BossReportContainerRow[] = s.containers
    .slice()
    .sort((a, b) => a.seqNo - b.seqNo)
    .map((c) => {
      const quantitiesBySku: Record<string, number> = {};
      const netWeightBySkuKg: Record<string, number> = {};
      for (const col of skuColumns) {
        quantitiesBySku[col] = 0;
        netWeightBySkuKg[col] = 0;
      }

      for (const li of c.loadItems) {
        const qty = li.actualQty > 0 ? li.actualQty : li.plannedQty;
        const unitKg = num(li.unitNetWeightKg);
        const netKg = qty * unitKg;
        quantitiesBySku[li.skuLabel] = (quantitiesBySku[li.skuLabel] || 0) + qty;
        netWeightBySkuKg[li.skuLabel] = (netWeightBySkuKg[li.skuLabel] || 0) + netKg;
        totalQtyBySku[li.skuLabel] = (totalQtyBySku[li.skuLabel] || 0) + qty;
        totalNetBySku[li.skuLabel] = (totalNetBySku[li.skuLabel] || 0) + netKg;
        grandTotalQty += qty;
        grandTotalNetKg += netKg;
      }

      return {
        seqNo: c.seqNo,
        containerNumber: c.containerNumber,
        sealNumber: c.sealNumber,
        loadingDate: fmtDate(c.loadingDate),
        quantitiesBySku,
        netWeightBySkuKg,
        photos: c.photos
          .filter((p) => p.slotIndex <= 6)
          .slice()
          .sort((a, b) => a.slotIndex - b.slotIndex)
          .map((p) => ({
            slotIndex: p.slotIndex,
            caption: p.caption || `Ảnh ${p.slotIndex}`,
            url: resolveMediaUrl(p.storageKey),
          })),
        cargoPhotos: c.photos
          .filter((p) => p.slotIndex >= 101)
          .slice()
          .sort((a, b) => a.slotIndex - b.slotIndex)
          .map((p, idx) => ({
            slotIndex: p.slotIndex,
            caption: p.caption || `Ảnh hàng hóa #${idx + 1}`,
            url: resolveMediaUrl(p.storageKey),
          })),
      };
    });

  const costing = calculateShipmentCosting({
    containerCount: s.containerCount,
    estimatedFxRate: num(s.estimatedFxRate) || 26110,
    actualFxRate: s.actualFxRate ? num(s.actualFxRate) : null,
    hasPackagingCost: s.hasPackagingCost,
    factoryCosts: s.factoryCosts.map((f) => ({
      productName: f.productName,
      category: f.category,
      quantityKg: num(f.quantityKg),
      unitPrice: num(f.unitPrice),
      currency: f.currency,
      manualTax: num(f.manualTax),
    })),
    packagingCosts: s.packagingCosts.map((p) => ({
      packagingType: p.packagingType,
      quantity: p.quantity,
      unitPrice: num(p.unitPrice),
      currency: p.currency,
      manualTax: num(p.manualTax),
    })),
    localCharges: s.localCharges.map((ch) => ({
      sortOrder: ch.sortOrder,
      chargeName: ch.chargeName,
      costGroup: ch.costGroup as "LOCAL_FOB" | "OCEAN_FREIGHT" | "INSURANCE_CIF",
      chargeBasis: ch.chargeBasis,
      unitLabel: ch.unitLabel,
      quantity: num(ch.quantity),
      rateAmount: num(ch.rateAmount),
      currency: ch.currency,
      vatPct: num(ch.vatPct),
      notes: ch.notes,
    })),
    totalNetWeightKg: grandTotalNetKg > 0 ? grandTotalNetKg : undefined,
    sellingIncoterm: s.sellingIncoterm,
    sellingPriceUsd: s.sellingPriceUsd ? num(s.sellingPriceUsd) : null,
  });

  const firstLoadingDate =
    rows.find((r) => r.loadingDate)?.loadingDate || new Date().toISOString().slice(0, 10);

  return {
    reportTitle: `BÁO CÁO ĐÓNG HÀNG & CHI PHÍ XUẤT KHẨU — ${s.code}`,
    shipmentCode: s.code,
    buyerName: s.buyerName,
    loadingDate: firstLoadingDate,
    loadingLocation: s.loadingLocation?.name || "Kho VietArgo",
    polPort: s.polPort || "HCM",
    podPort: s.podPort || "—",
    shippingLineName: s.shippingLine?.name || "—",
    containerSummary: `${s.containerCount} × ${s.containerType}`,
    skuColumns,
    rows,
    totals: {
      quantitiesBySku: totalQtyBySku,
      netWeightBySkuKg: totalNetBySku,
      grandTotalQty,
      grandTotalNetKg,
    },
    financialSummary: {
      estimatedFxRate: num(s.estimatedFxRate),
      actualFxRate: s.actualFxRate ? num(s.actualFxRate) : null,
      fxRateUsed: costing.fxRateUsed,
      factoryTotalVnd: costing.factoryTotalVnd,
      packagingTotalVnd: costing.packagingTotalVnd,
      localFobChargesVnd: costing.localFobChargesVnd,
      oceanFreightVnd: costing.oceanFreightVnd,
      insuranceCifVnd: costing.insuranceCifVnd,
      fobTotalVnd: costing.fobTotalVnd,
      fobTotalUsd: costing.fobTotalUsd,
      cfrTotalVnd: costing.cfrTotalVnd,
      cfrTotalUsd: costing.cfrTotalUsd,
      cifTotalVnd: costing.cifTotalVnd,
      cifTotalUsd: costing.cifTotalUsd,
      fobUsdPerMt: costing.fobUsdPerMt,
      cfrUsdPerMt: costing.cfrUsdPerMt,
      cifUsdPerMt: costing.cifUsdPerMt,
      sellingIncoterm: s.sellingIncoterm,
      sellingPriceUsd: costing.sellingPriceUsd,
      estimatedProfitUsd: costing.estimatedProfitUsd,
      fxVarianceVnd: costing.fxVarianceVnd,
    },
  };
}

/**
 * Strictly sanitized Buyer Packing List DTO — ZERO internal factory costs,
 * ZERO supplier names, ZERO VND local charges, ZERO profit margins.
 */
export function buildBuyerReportDTO(s: ShipmentRecordForReport): BuyerReportDTO {
  const skuAgg = new Map<string, { totalQty: number; totalNetWeightKg: number }>();
  let grandTotalQty = 0;
  let grandTotalNetKg = 0;

  const containers = s.containers
    .slice()
    .sort((a, b) => a.seqNo - b.seqNo)
    .map((c) => {
      const items = c.loadItems.map((li) => {
        const qty = li.actualQty > 0 ? li.actualQty : li.plannedQty;
        const unitKg = num(li.unitNetWeightKg);
        const totalKg = Number((qty * unitKg).toFixed(3));
        grandTotalQty += qty;
        grandTotalNetKg += totalKg;

        const cur = skuAgg.get(li.skuLabel) || { totalQty: 0, totalNetWeightKg: 0 };
        cur.totalQty += qty;
        cur.totalNetWeightKg += totalKg;
        skuAgg.set(li.skuLabel, cur);

        return {
          skuLabel: li.skuLabel,
          quantity: qty,
          unitNetWeightKg: unitKg,
          totalNetWeightKg: totalKg,
        };
      });

      return {
        seqNo: c.seqNo,
        containerNumber: c.containerNumber,
        sealNumber: c.sealNumber,
        loadingDate: fmtDate(c.loadingDate),
        items,
      };
    });

  return {
    reportTitle: `PACKING LIST & LOADING REPORT — ${s.code}`,
    shipmentCode: s.code,
    buyerName: s.buyerName,
    bookingNumber: s.bookingNumber,
    billOfLading: s.billOfLading,
    shippingLineName: s.shippingLine?.name || "—",
    polPort: s.polPort || "HCM",
    podPort: s.podPort || "—",
    etd: fmtDate(s.etd),
    eta: fmtDate(s.eta),
    containerSummary: `${s.containerCount} × ${s.containerType}`,
    containers,
    skuTotals: Array.from(skuAgg.entries()).map(([skuLabel, v]) => ({
      skuLabel,
      totalQty: v.totalQty,
      totalNetWeightKg: Number(v.totalNetWeightKg.toFixed(3)),
    })),
    grandTotalQty,
    grandTotalNetKg: Number(grandTotalNetKg.toFixed(3)),
  };
}
