import { describe, expect, it } from "vitest";
import { calculateLclSummary } from "./lcl-calculator";
import type { SkuInput } from "./types";

function makeSku(overrides: Partial<SkuInput> = {}): SkuInput {
  return {
    id: "sku-1",
    name: "Kiện hàng mẫu",
    color: "#2563eb",
    lengthMm: 500,
    widthMm: 400,
    heightMm: 400,
    quantity: 50,
    weightKg: 15,
    orientation: "rotatable",
    maxStack: 0,
    ...overrides,
  };
}

describe("calculateLclSummary", () => {
  it("computes CBM-driven W/M for light/voluminous LCL cargo without recommending FCL", () => {
    // 50 boxes * (0.5 * 0.4 * 0.4 = 0.08 m3) = 4.00 CBM; weight = 750 kg = 0.75 MT
    const res = calculateLclSummary([makeSku()]);
    expect(res.totalPackages).toBe(50);
    expect(res.totalVolumeCbm).toBeCloseTo(4.0, 4);
    expect(res.totalGrossWeightKg).toBe(750);
    expect(res.totalGrossWeightMt).toBeCloseTo(0.75, 4);
    expect(res.billingBasis).toBe("CBM");
    expect(res.chargeableWm).toBeCloseTo(4.0, 4);
    expect(res.recommendSwitchToFcl20).toBe(false);
  });

  it("computes TON-driven W/M for dense cargo and advises switching to FCL 20' above 14 MT", () => {
    // 100 boxes * 0.04 m3 = 4.0 CBM; 100 * 160 kg = 16,000 kg = 16.0 MT
    const res = calculateLclSummary([
      makeSku({
        lengthMm: 400,
        widthMm: 400,
        heightMm: 250,
        quantity: 100,
        weightKg: 160,
      }),
    ]);
    expect(res.billingBasis).toBe("TON");
    expect(res.chargeableWm).toBeCloseTo(16.0, 4);
    expect(res.recommendSwitchToFcl20).toBe(true);
  });

  it("recommends switching to FCL 20' when volume >= 14 CBM", () => {
    // 200 boxes * 0.08 m3 = 16.0 CBM
    const res = calculateLclSummary([makeSku({ quantity: 200, weightKg: 10 })]);
    expect(res.totalVolumeCbm).toBeCloseTo(16.0, 4);
    expect(res.recommendSwitchToFcl20).toBe(true);
  });
});
