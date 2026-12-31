import { describe, expect, it } from "vitest";
import { calculateShipmentCosting, createDefaultLocalChargesTemplate } from "./costing";

describe("VietArgo Costing Engine (Excel parity)", () => {
  it("matches VietArgo's exact Excel sheet totals to the single VND (110,938,150 Net + 2,921,972 VAT = 113,860,122)", () => {
    const template = createDefaultLocalChargesTemplate("HCM", "KATTUPALI", "TRÀ VINH - CÁT LÁI");
    // Set O.F = 2850 USD exactly as in docs/trash/Chi phí nội địa/image.png
    template[0].rateAmount = 2850;

    const res = calculateShipmentCosting({
      containerCount: 1,
      estimatedFxRate: 26110,
      hasPackagingCost: false,
      factoryCosts: [],
      packagingCosts: [],
      localCharges: template,
    });

    expect(res.charges[0].netVnd).toBe(74413500);
    expect(res.charges[0].vatVnd).toBe(0);
    expect(res.charges[1].chargeName).toBe("Insurance"); // Grouped directly under O.F
    expect(res.charges[2].netVnd).toBe(6005300); // THC 230 USD
    expect(res.charges[2].vatVnd).toBe(480424);
    expect(res.chargesNetVnd).toBe(110938150);
    expect(res.chargesVatVnd).toBe(2921972);
    expect(res.chargesGrandTotalVnd).toBe(113860122);
  });

  it("keeps Green PER_SHIPMENT fees fixed at qty=1 while multiplying PER_CONTAINER fees by containerCount=3", () => {
    const template = createDefaultLocalChargesTemplate();
    template[0].rateAmount = 2000;

    const res = calculateShipmentCosting({
      containerCount: 3,
      estimatedFxRate: 26000,
      hasPackagingCost: false,
      factoryCosts: [
        {
          productName: "Than đòn - Sì ke",
          quantityKg: 60000,
          unitPrice: 18000,
          currency: "VND",
          manualTax: 0,
        },
      ],
      packagingCosts: [
        {
          packagingType: "Thùng carton",
          quantity: 4000,
          unitPrice: 12000,
          currency: "VND",
          manualTax: 0,
        },
      ],
      localCharges: template,
    });

    const billRow = res.charges.find((c) => c.chargeName === "BILL")!;
    const telexRow = res.charges.find((c) => c.chargeName === "TELEX")!;
    const coRow = res.charges.find((c) => c.chargeName === "C/O")!;
    const thcRow = res.charges.find((c) => c.chargeName === "THC")!;
    const batRow = res.charges.find((c) => c.chargeName === "BẠT")!;

    // Green document rows stay at qty = 1 for 3 containers
    expect(billRow.effectiveQty).toBe(1);
    expect(telexRow.effectiveQty).toBe(1);
    expect(coRow.effectiveQty).toBe(1);

    // Per-container rows multiply by 3
    expect(thcRow.effectiveQty).toBe(3);
    expect(batRow.effectiveQty).toBe(3);

    // Packaging toggle OFF -> 0 VND
    expect(res.packagingTotalVnd).toBe(0);

    // FOB excludes Ocean Freight; CFR includes Ocean Freight
    expect(res.cfrTotalVnd - res.fobTotalVnd).toBe(res.oceanFreightVnd);
    expect(res.fobUsdPerMt).toBeGreaterThan(0);
    expect(res.cfrUsdPerMt!).toBeGreaterThan(res.fobUsdPerMt!);
  });

  it("computes Dual-Snapshot FX variance when Stage 2 actualFxRate differs from Stage 1 estimatedFxRate", () => {
    const template = createDefaultLocalChargesTemplate();
    template[0].rateAmount = 2000;

    const res = calculateShipmentCosting({
      containerCount: 1,
      estimatedFxRate: 25500,
      actualFxRate: 26200,
      hasPackagingCost: false,
      factoryCosts: [],
      packagingCosts: [],
      localCharges: template,
    });

    expect(res.fxRateUsed).toBe(26200);
    expect(res.fxVarianceVnd).not.toBeNull();
    expect(res.fxVarianceVnd!).toBeGreaterThan(0);
  });

  it("calculates factory and packaging taxes by percentage (%)", () => {
    const res = calculateShipmentCosting({
      containerCount: 1,
      estimatedFxRate: 26000,
      hasPackagingCost: true,
      factoryCosts: [
        {
          productName: "Than đòn",
          quantityKg: 1000,
          unitPrice: 20000, // 20,000,000 VND
          currency: "VND",
          manualTax: 8, // 8% = 1,600,000 VND -> 21,600,000 VND
        },
      ],
      packagingCosts: [
        {
          packagingType: "Thùng carton",
          quantity: 100,
          unitPrice: 10000, // 1,000,000 VND
          currency: "VND",
          manualTax: 10, // 10% = 100,000 VND -> 1,100,000 VND
        },
      ],
      localCharges: [],
    });

    expect(res.factoryTotalVnd).toBe(21600000);
    expect(res.packagingTotalVnd).toBe(1100000);
    expect(res.fobTotalVnd).toBe(22700000);
  });

  it("supports Dual Tax Mode (FIXED_AMOUNT direct VND) across Factory, Packaging, and Local Charges", () => {
    const res = calculateShipmentCosting({
      containerCount: 1,
      estimatedFxRate: 26000,
      hasPackagingCost: true,
      factoryCosts: [
        {
          productName: "Than đòn - Xì ke",
          quantityKg: 1000,
          unitPrice: 21000, // Real price 21,000,000 VND
          currency: "VND",
          taxMode: "FIXED_AMOUNT",
          manualTax: 1200000, // 8% on declared 15,000,000 VND invoice base
        },
      ],
      packagingCosts: [
        {
          packagingType: "Thùng carton 10kg",
          quantity: 100,
          unitPrice: 10000,
          currency: "VND",
          taxMode: "FIXED_AMOUNT",
          manualTax: 50000,
        },
      ],
      localCharges: [
        {
          sortOrder: 1,
          chargeName: "Trucking",
          costGroup: "LOCAL_FOB",
          chargeBasis: "PER_CONTAINER",
          unitLabel: "Cont",
          quantity: 1,
          rateAmount: 10000000,
          currency: "VND",
          taxMode: "FIXED_AMOUNT",
          vatPct: 0,
          fixedVatAmount: 600000,
        },
      ],
    });

    expect(res.factoryTotalVnd).toBe(22200000);
    expect(res.packagingTotalVnd).toBe(1050000);
    expect(res.localFobChargesVnd).toBe(10600000);
    expect(res.fobTotalVnd).toBe(33850000);
  });
});
