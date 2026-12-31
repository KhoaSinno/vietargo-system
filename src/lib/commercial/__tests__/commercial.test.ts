import { describe, expect, it } from "vitest";
import { resolveIncotermsLogistics } from "../incoterms";
import { usdToEnglishWords, vndToVietnameseWords } from "../number-to-words";
import { calculateCommercialTotals } from "../deposit-calculator";
import {
  defaultDomesticSide,
  formatDomesticDocNumber,
  formatExportDocNumber,
} from "../doc-numbering";

describe("Phase 9 — Incoterms 2020 Logic", () => {
  it("resolves FOB with POL required and POD/Place defaulting to TBA", () => {
    const res = resolveIncotermsLogistics({
      incoterm: "FOB",
      portOfLoading: "Ho Chi Minh Port, Vietnam",
      portOfDischarge: "",
      placeOfDelivery: "",
    });
    expect(res.totalRowLabel).toBe("TOTAL FOB HO CHI MINH PORT, VIETNAM");
    expect(res.portOfDischarge).toBe("TBA");
    expect(res.placeOfDelivery).toBe("TBA");
    expect(res.missingRequiredFields).toEqual([]);
  });

  it("resolves CIF and CNF/C&F/CF group separately with POD anchor", () => {
    const cif = resolveIncotermsLogistics({
      incoterm: "CIF",
      portOfLoading: "Ho Chi Minh Port",
      portOfDischarge: "Tokyo Port",
    });
    expect(cif.rule.includesInsurance).toBe(true);
    expect(cif.totalRowLabel).toBe("TOTAL CIF TOKYO PORT");
    expect(cif.placeOfDelivery).toBe("TBA");

    const cnf = resolveIncotermsLogistics({
      incoterm: "CNF",
      portOfLoading: "Ho Chi Minh Port",
      portOfDischarge: "Busan Port",
    });
    expect(cnf.rule.includesInsurance).toBe(false);
    expect(cnf.rule.group).toBe("CNF_GROUP");
    expect(cnf.totalRowLabel).toBe("TOTAL CNF BUSAN PORT");
  });

  it("requires POL, POD and Place of Delivery for DDP and DAP/DP", () => {
    const missing = resolveIncotermsLogistics({
      incoterm: "DDP",
      portOfLoading: "Ho Chi Minh Port",
      portOfDischarge: "Sydney Port",
      placeOfDelivery: "",
    });
    expect(missing.missingRequiredFields).toEqual(["placeOfDelivery"]);

    const complete = resolveIncotermsLogistics({
      incoterm: "DDP",
      portOfLoading: "Ho Chi Minh Port",
      portOfDischarge: "Sydney Port",
      placeOfDelivery: "Dookki Store, Sydney",
    });
    expect(complete.missingRequiredFields).toEqual([]);
    expect(complete.totalRowLabel).toBe("TOTAL DDP DOOKKI STORE, SYDNEY");
  });
});

describe("Phase 9 — Deposit & Bank-Fee Shortfall Calculator", () => {
  it("computes PI deposit and CI balance with actual-received bank shortfall override", () => {
    // Example directly from ss.md:
    // PI = $20,000, fixed deposit = $10,000
    // CI actual tonnage = $19,000; buyer wired $10,000, VietArgo received $9,990 ($10 bank fee)
    const ciDefault = calculateCommercialTotals({
      lines: [{ quantity: 21.3, unitPrice: 892.018779 }], // ~$19,000.00
      currency: "USD",
      taxMode: "PERCENT",
      taxValue: 0,
      depositMode: "FIXED_AMOUNT",
      depositRateOrFixed: 10000,
      inheritedDepositExpected: 10000,
      overrideDepositActual: false,
      depositActualReceived: null,
    });
    expect(ciDefault.totalAmount).toBe(19000);
    expect(ciDefault.depositExpectedAmount).toBe(10000);
    expect(ciDefault.bankFeeShortfall).toBe(0);
    expect(ciDefault.balanceDueAmount).toBe(9000);

    const ciWithShortfall = calculateCommercialTotals({
      lines: [{ quantity: 19, unitPrice: 1000 }],
      currency: "USD",
      taxMode: "PERCENT",
      taxValue: 0,
      depositMode: "FIXED_AMOUNT",
      depositRateOrFixed: 10000,
      inheritedDepositExpected: 10000,
      overrideDepositActual: true,
      depositActualReceived: 9990,
    });
    expect(ciWithShortfall.bankFeeShortfall).toBe(10);
    expect(ciWithShortfall.depositEffectiveAmount).toBe(9990);
    expect(ciWithShortfall.balanceDueAmount).toBe(9010);
  });

  it("supports both percentage and fixed-amount tax modes", () => {
    const pct = calculateCommercialTotals({
      lines: [{ quantity: 1000, unitPrice: 21000 }],
      currency: "VND",
      taxMode: "PERCENT",
      taxValue: 8,
      depositMode: "PERCENT",
      depositRateOrFixed: 30,
      overrideDepositActual: false,
    });
    expect(pct.subtotalAmount).toBe(21_000_000);
    expect(pct.taxAmount).toBe(1_680_000);
    expect(pct.totalAmount).toBe(22_680_000);

    const fixed = calculateCommercialTotals({
      lines: [{ quantity: 1000, unitPrice: 21000 }],
      currency: "VND",
      taxMode: "FIXED_AMOUNT",
      taxValue: 1_200_000, // e.g. 8% on invoice base 15,000,000 VND
      depositMode: "PERCENT",
      depositRateOrFixed: 0,
      overrideDepositActual: false,
    });
    expect(fixed.taxAmount).toBe(1_200_000);
    expect(fixed.totalAmount).toBe(22_200_000);
  });
});

describe("Phase 9 — Number-to-Words & Document Numbering", () => {
  it("converts USD to English words cleanly", () => {
    expect(usdToEnglishWords(100)).toBe("US Dollars one hundred only (USD 100.00)");
    expect(usdToEnglishWords(19010.5)).toBe(
      "US Dollars nineteen thousand ten and fifty cents only (USD 19,010.50)"
    );
  });

  it("converts VND to Vietnamese words cleanly", () => {
    expect(vndToVietnameseWords(20_000_000)).toBe("Hai mươi triệu đồng chẵn");
    expect(vndToVietnameseWords(105_000)).toBe("Một trăm lẻ năm nghìn đồng chẵn");
  });

  it("formats export and domestic document numbers accurately", () => {
    const d = new Date("2026-12-31T00:00:00Z");
    expect(formatExportDocNumber("PRICE_QUOTATION", 1, d)).toBe("VIAG001/2026");
    expect(formatExportDocNumber("SALES_CONTRACT", 1, d)).toBe("SC2026.12.31");
    expect(formatExportDocNumber("SALES_CONTRACT", 2, d)).toBe("SC2026.12.31-02");

    expect(defaultDomesticSide("GOODS_SELL")).toBe("SELLER");
    expect(defaultDomesticSide("GOODS_BUY")).toBe("BUYER");
    expect(formatDomesticDocNumber("SERVICE_BUY", "BUYER", 3, d)).toBe("TN-DV-M-003/2026");
    expect(formatDomesticDocNumber("GOODS_BUY", "BUYER", 4, d)).toBe("TN-HH-M-004/2026");
    expect(formatDomesticDocNumber("GOODS_SELL", "SELLER", 5, d)).toBe("TN-HH-B-005/2026");
  });
});
