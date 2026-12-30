import { describe, expect, it } from "vitest";
import { buildBossReportDTO, buildBuyerReportDTO, type ShipmentRecordForReport } from "./report-builder";

const MOCK_SHIPMENT: ShipmentRecordForReport = {
  code: "VA-2026-001",
  buyerName: "Al-Noor Trading LLC",
  containerCount: 2,
  containerType: "40HC",
  bookingNumber: "283064008",
  billOfLading: "MAEU283064008",
  polPort: "HCM",
  podPort: "Kattupalli",
  etd: new Date("2026-05-10"),
  eta: new Date("2026-05-22"),
  estimatedFxRate: 26110,
  actualFxRate: 26200,
  hasPackagingCost: false,
  sellingIncoterm: "FOB",
  sellingPriceUsd: 45000,
  shippingLine: { name: "Maersk Line" },
  loadingLocation: { name: "Kho Trà Vinh" },
  containers: [
    {
      seqNo: 1,
      containerNumber: "MSCU1111111",
      sealNumber: "SL001",
      loadingDate: new Date("2026-05-08"),
      loadItems: [
        { skuLabel: "Loại 1", plannedQty: 20, actualQty: 20, unitNetWeightKg: 10, totalNetWeightKg: 200 },
      ],
      photos: [{ slotIndex: 1, caption: "Lót nilon", storageKey: "shipments/1/cont-1/slot-1.jpg" }],
    },
    {
      seqNo: 2,
      containerNumber: "MSCU2222222",
      sealNumber: "SL002",
      loadingDate: new Date("2026-05-08"),
      loadItems: [
        { skuLabel: "Loại 2", plannedQty: 33, actualQty: 33, unitNetWeightKg: 15, totalNetWeightKg: 495 },
      ],
      photos: [],
    },
  ],
  factoryCosts: [
    { productName: "Than đòn", category: "Than", quantityKg: 10000, unitPrice: 18000, currency: "VND", manualTax: 0 },
  ],
  packagingCosts: [],
  localCharges: [
    {
      sortOrder: 1,
      chargeName: "O.F HCM-KATTUPALI",
      costGroup: "OCEAN_FREIGHT",
      chargeBasis: "PER_CONTAINER",
      unitLabel: "Cont",
      quantity: 2,
      rateAmount: 2850,
      currency: "USD",
      vatPct: 0,
      notes: null,
    },
  ],
};

describe("Boss & Buyer Report Builders", () => {
  it("builds Boss Report matching multi-container Loại 1..N & Net Weight 1..N layout", () => {
    const boss = buildBossReportDTO(MOCK_SHIPMENT);
    expect(boss.skuColumns).toEqual(["Loại 1", "Loại 2"]);
    expect(boss.rows).toHaveLength(2);
    expect(boss.totals.quantitiesBySku["Loại 1"]).toBe(20);
    expect(boss.totals.quantitiesBySku["Loại 2"]).toBe(33);
    expect(boss.totals.netWeightBySkuKg["Loại 1"]).toBe(200);
    expect(boss.totals.netWeightBySkuKg["Loại 2"]).toBe(495);
    expect(boss.financialSummary.oceanFreightVnd).toBeGreaterThan(0);
  });

  it("strictly sanitizes Buyer Report so zero internal costs or margins leak", () => {
    const buyer = buildBuyerReportDTO(MOCK_SHIPMENT);
    const serialized = JSON.stringify(buyer);
    expect(serialized).not.toContain("factoryTotalVnd");
    expect(serialized).not.toContain("fobTotalVnd");
    expect(serialized).not.toContain("estimatedProfitUsd");
    expect(buyer.grandTotalQty).toBe(53);
    expect(buyer.grandTotalNetKg).toBe(695);
  });
});
