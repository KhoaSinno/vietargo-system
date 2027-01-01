import { describe, expect, it } from "vitest";
import { computePalletUpsellAdvice } from "../pallet-upsell";

describe("Phase 11 — Full-Pallet Upsell Advisor", () => {
  it("advises adding 10 cartons when buyer orders 40 out of 50 per pallet", () => {
    const res = computePalletUpsellAdvice({
      cartonsPerFullPallet: 50,
      orderedCartons: 40,
    });
    expect(res.shouldSuggestUpsell).toBe(true);
    expect(res.fullPallets).toBe(0);
    expect(res.remainderCartons).toBe(40);
    expect(res.cartonsNeededForFullPallet).toBe(10);
    expect(res.fillPctLastPallet).toBe(80);
    expect(res.recommendedTotalCartons).toBe(50);
    expect(res.recommendedTotalPallets).toBe(1);
  });

  it("handles exact full pallet multiples with zero upsell needed", () => {
    const res = computePalletUpsellAdvice({
      cartonsPerFullPallet: 50,
      orderedCartons: 100,
    });
    expect(res.shouldSuggestUpsell).toBe(false);
    expect(res.fullPallets).toBe(2);
    expect(res.cartonsNeededForFullPallet).toBe(0);
    expect(res.fillPctLastPallet).toBe(100);
  });

  it("handles multi-pallet partial orders cleanly", () => {
    const res = computePalletUpsellAdvice({
      cartonsPerFullPallet: 50,
      orderedCartons: 110,
    });
    expect(res.fullPallets).toBe(2);
    expect(res.remainderCartons).toBe(10);
    expect(res.cartonsNeededForFullPallet).toBe(40);
    expect(res.recommendedTotalCartons).toBe(150);
    expect(res.recommendedTotalPallets).toBe(3);
  });
});
