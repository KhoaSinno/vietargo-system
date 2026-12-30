import { describe, expect, it } from "vitest";
import { solvePalletPlan, type PalletPlanInput } from "./pallet-solver";

function makeDefaultPalletInput(overrides: Partial<PalletPlanInput> = {}): PalletPlanInput {
  return {
    unit: "mm",
    boxLengthMm: 600,
    boxWidthMm: 400,
    boxHeightMm: 300,
    boxWeightKg: 12,
    totalBoxes: 500,
    uprightOnly: true,
    palletId: "1210",
    containerType: "40HC",
    palletMaterial: "wood",
    ispm15Certified: false,
    maxPalletHeightMm: 2490,
    palletThicknessMm: 150,
    palletWeightKg: 25,
    palletMaxLoadKg: 1000,
    overhangMm: 0,
    boxGapMm: 0,
    wrapThicknessMm: 3,
    interlayerMm: 0,
    topCapMm: 0,
    forkliftEntry: "4-way",
    palletGapInContMm: 30,
    forkliftLiftMm: 80,
    allowDoubleStack: false,
    ectKnPerM: 0,
    fluteThicknessMm: 0,
    safetyFactor: 3,
    ...overrides,
  };
}

describe("solvePalletPlan", () => {
  it("matches the exact XNK Academy default 500-box pallet scenario", () => {
    const res = solvePalletPlan(makeDefaultPalletInput());

    // 5 boxes per layer x 7 layers = 35 boxes/pallet (100% coverage on 1200x1000)
    expect(res.boxesPerLayer).toBe(5);
    expect(res.layersPerPallet).toBe(7);
    expect(res.boxesPerPallet).toBe(35);
    expect(res.coveragePct).toBeCloseTo(100, 1);

    // Outer dims & weight
    expect(res.fullPalletOuterL).toBe(1206);
    expect(res.fullPalletOuterW).toBe(1006);
    expect(res.fullPalletHeightMm).toBe(2250);
    expect(res.fullPalletWeightKg).toBe(445);

    // Order totals: 14 full + 1 partial (10 boxes) = 15 pallets, 6,375 kg
    expect(res.totalPallets).toBe(15);
    expect(res.fullPalletsCount).toBe(14);
    expect(res.lastPalletBoxes).toBe(10);
    expect(res.lastPalletLayers).toBe(2);
    expect(res.lastPalletHeightMm).toBe(750);
    expect(res.lastPalletWeightKg).toBe(145);
    expect(res.totalOrderWeightKg).toBe(6375);

    // Container 40' HC: 20 pallets per floor, 700 boxes max, 255 mm door margin
    expect(res.palletsPerFloor).toBe(20);
    expect(res.maxPalletsPerCont).toBe(20);
    expect(res.maxBoxesPerCont).toBe(700);
    expect(res.doorClearanceMarginMm).toBe(255);
    expect(res.fitsDoor).toBe(true);
    expect(res.containersNeeded).toBe(1);

    // Comparison table across all 6 pallet standards
    const eur = res.comparisons.find((c) => c.palletId === "1208")!;
    expect(eur.palletsPerCont).toBe(23);
    expect(eur.boxesPerCont).toBe(644);

    const p1010 = res.comparisons.find((c) => c.palletId === "1010")!;
    expect(p1010.palletsPerCont).toBe(22);
    expect(p1010.boxesPerCont).toBe(616);
  });

  it("validates ECT/McKee compression strength when provided", () => {
    const weakRes = solvePalletPlan(
      makeDefaultPalletInput({ ectKnPerM: 3.0, fluteThicknessMm: 3.0, safetyFactor: 3 })
    );
    expect(weakRes.palletWarnings.some((w) => w.code === "ECT_FAIL")).toBe(true);

    const strongRes = solvePalletPlan(
      makeDefaultPalletInput({ ectKnPerM: 12.0, fluteThicknessMm: 6.5, safetyFactor: 3 })
    );
    expect(strongRes.palletWarnings.some((w) => w.code === "ECT_FAIL")).toBe(false);
    expect(strongRes.palletSafeChecks.some((s) => s.includes("McKee"))).toBe(true);
  });

  it("matches VietArgo Plastic D4-1137R (20 in 40', 10 in 20') and warns above 600 kg dynamic load", () => {
    const res40 = solvePalletPlan(
      makeDefaultPalletInput({
        palletId: "va-plastic-d4-1137r",
        palletMaterial: "plastic",
        palletThicknessMm: 125,
        palletWeightKg: 7,
        palletMaxLoadKg: 1800,
        containerType: "40HC",
        boxLengthMm: 500,
        boxWidthMm: 350,
        boxHeightMm: 280,
        boxWeightKg: 15,
      })
    );
    expect(res40.palletsPerFloor).toBe(20);
    expect(res40.palletWarnings.some((w) => w.code === "DYNAMIC_LOAD_EXCEEDED")).toBe(true);

    const res20 = solvePalletPlan(
      makeDefaultPalletInput({
        palletId: "va-plastic-d4-1137r",
        palletMaterial: "plastic",
        palletThicknessMm: 125,
        palletWeightKg: 7,
        palletMaxLoadKg: 1800,
        containerType: "20DC",
      })
    );
    expect(res20.palletsPerFloor).toBe(10);
  });

  it("matches VietArgo Wooden Pallet 90x110 cm capacity (26 in 40', 12 in 20')", () => {
    const res40 = solvePalletPlan(
      makeDefaultPalletInput({
        palletId: "va-wood-90x110",
        palletMaterial: "wood",
        palletThicknessMm: 150,
        palletWeightKg: 12,
        palletGapInContMm: 15,
        forkliftEntry: "4-way",
        containerType: "40HC",
      })
    );
    expect(res40.palletsPerFloor).toBe(26);

    const res20 = solvePalletPlan(
      makeDefaultPalletInput({
        palletId: "va-wood-90x110",
        palletMaterial: "wood",
        palletThicknessMm: 150,
        palletWeightKg: 12,
        palletGapInContMm: 15,
        forkliftEntry: "4-way",
        containerType: "20DC",
      })
    );
    expect(res20.palletsPerFloor).toBe(12);
  });

  it("supports PP/Kraft bags on pallets with bulge, vertical compression, and bag interlock guidance", () => {
    const bagRes = solvePalletPlan(
      makeDefaultPalletInput({
        cargoType: "bag",
        bagBulgeMm: 15,
        bagCompressionPct: 5,
        boxLengthMm: 550,
        boxWidthMm: 380,
        boxHeightMm: 200,
        boxWeightKg: 10,
        palletId: "va-plastic-d4-1137r",
        palletMaterial: "plastic",
        palletThicknessMm: 125,
        palletWeightKg: 7,
        palletMaxLoadKg: 1800,
      })
    );
    expect(bagRes.layerBoxH).toBe(190); // 200mm * 0.95 compression
    expect(bagRes.boxesPerLayer).toBeGreaterThan(0);
    expect(bagRes.palletWarnings.some((w) => w.code === "BAG_INTERLOCK")).toBe(true);
    expect(bagRes.palletWarnings.some((w) => w.code === "ECT_UNCHECKED")).toBe(false);
  });
});
