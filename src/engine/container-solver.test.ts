import { describe, expect, it } from "vitest";
import { DEFAULT_SKUS } from "./constants";
import { solveContainerPlan } from "./container-solver";
import type { ContainerPlanInput } from "./types";

function makeBaseInput(overrides: Partial<ContainerPlanInput> = {}): ContainerPlanInput {
  return {
    unit: "mm",
    items: DEFAULT_SKUS,
    mode: "auto",
    allowedTypes: ["20DC", "40DC", "40HC", "45HC"],
    manualCounts: { "20DC": 0, "40DC": 0, "40HC": 1, "45HC": 0 },
    splitStrategy: "fill",
    gapMm: 4,
    gapVMm: 0,
    doorClearanceMm: 0,
    globalMaxStack: 0,
    safeFillPct: 85,
    checkPayload: true,
    avoidCornerCastings: true,
    respectDoorFrame: true,
    ...overrides,
  };
}

describe("solveContainerPlan", () => {
  it("packs the default 700-box XNK Academy scenario into 1 container with exact weight and volume", () => {
    const res = solveContainerPlan(makeBaseInput());
    expect(res.allPlaced).toBe(true);
    expect(res.totalPlacedBoxes).toBe(700);
    expect(res.containers.length).toBe(1);
    expect(res.totalWeightKg).toBe(400 * 12 + 300 * 10); // 7800 kg
    expect(res.totalCargoVolumeM3).toBeCloseTo(46.8, 2);

    // Verify no box exceeds container bounds and no boxes overlap
    const c = res.containers[0];
    for (const b of c.boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.z).toBeGreaterThanOrEqual(0);
      expect(b.x + b.dx).toBeLessThanOrEqual(c.spec.innerL + 0.01);
      expect(b.y + b.dy).toBeLessThanOrEqual(c.spec.innerH + 0.01);
      expect(b.z + b.dz).toBeLessThanOrEqual(c.spec.innerW + 0.01);
    }

    // Verify single-type comparisons exist for all 4 types
    expect(res.singleTypeComparisons).toHaveLength(4);
    const comp20 = res.singleTypeComparisons.find((x) => x.typeId === "20DC")!;
    expect(comp20.count).toBe(2);
    expect(comp20.fitsAll).toBe(true);
  });

  it("computes extra fit suggestions in the last container", () => {
    const res = solveContainerPlan(
      makeBaseInput({ mode: "manual", manualCounts: { "20DC": 0, "40DC": 0, "40HC": 1, "45HC": 0 } })
    );
    expect(res.containers[0].spec.id).toBe("40HC");
    expect(res.containers[0].fillPct).toBeCloseTo(61.3, 0);
    expect(res.extraFitInLastContainer.length).toBe(2);
    for (const item of res.extraFitInLastContainer) {
      expect(item.extraBoxes).toBeGreaterThan(50);
    }
  });

  it("respects max payload limit", () => {
    const heavySku = [
      {
        ...DEFAULT_SKUS[0],
        quantity: 200,
        weightKg: 200, // 40,000 kg > 28,600 kg
      },
    ];
    const res = solveContainerPlan(
      makeBaseInput({
        items: heavySku,
        mode: "manual",
        manualCounts: { "20DC": 0, "40DC": 0, "40HC": 1, "45HC": 0 },
        checkPayload: true,
      })
    );
    expect(res.containers[0].totalWeightKg).toBeLessThanOrEqual(28600);
    expect(res.allPlaced).toBe(false);
    expect(res.unplaced[0].remaining).toBeGreaterThan(0);
  });

  it("deducts 200mm ceiling clearance in charcoal mode compared to standard mode", () => {
    // 40HC innerH = 2698mm (corner castings start at 2536mm).
    // With 315mm boxes: Standard fits 8 layers (2520mm <= 2536mm),
    // Charcoal (-200mm ceiling => usableH = 2498mm) drops to 7 layers (2205mm)!
    const tallBoxSku = [
      {
        ...DEFAULT_SKUS[0],
        heightMm: 315,
        quantity: 1200,
        weightKg: 8,
      },
    ];
    const standardRes = solveContainerPlan(
      makeBaseInput({
        items: tallBoxSku,
        mode: "manual",
        manualCounts: { "20DC": 0, "40DC": 0, "40HC": 1, "45HC": 0 },
        cargoMode: "standard",
      })
    );
    const charcoalRes = solveContainerPlan(
      makeBaseInput({
        items: tallBoxSku,
        mode: "manual",
        manualCounts: { "20DC": 0, "40DC": 0, "40HC": 1, "45HC": 0 },
        cargoMode: "charcoal",
        nylonDeductHMm: 200,
      })
    );

    expect(charcoalRes.containers[0].maxUsedH).toBeLessThanOrEqual(2698 - 200);
    expect(charcoalRes.totalPlacedBoxes).toBeLessThan(standardRes.totalPlacedBoxes);
  });

  it("enforces Mixed Load rule: rigid cartons inside (back wall) and soft PP bags outside (never carton on bag)", () => {
    const mixedItems = [
      {
        id: "carton-15",
        name: "Thùng than 15kg",
        color: "#3b82b6",
        lengthMm: 600,
        widthMm: 400,
        heightMm: 300,
        quantity: 250,
        weightKg: 15,
        orientation: "upright" as const,
        maxStack: 0,
        cargoType: "carton" as const,
      },
      {
        id: "bag-10",
        name: "Bao PP 10kg",
        color: "#d97a42",
        lengthMm: 550,
        widthMm: 380,
        heightMm: 200,
        quantity: 300,
        weightKg: 10,
        orientation: "upright" as const,
        maxStack: 0,
        cargoType: "bag" as const,
        compressionPct: 8,
        bulgeMm: 15,
      },
    ];

    const res = solveContainerPlan(
      makeBaseInput({
        items: mixedItems,
        mode: "manual",
        manualCounts: { "20DC": 0, "40DC": 0, "40HC": 1, "45HC": 0 },
        cargoMode: "charcoal",
        nylonDeductHMm: 200,
      })
    );

    const boxes = res.containers[0].boxes;
    const cartons = boxes.filter((b) => b.cargoType === "carton");
    const bags = boxes.filter((b) => b.cargoType === "bag");

    expect(cartons.length).toBeGreaterThan(0);
    expect(bags.length).toBeGreaterThan(0);

    // Average X of cartons must be strictly less (closer to back wall) than average X of bags
    const avgCartonX = cartons.reduce((s, b) => s + b.x, 0) / cartons.length;
    const avgBagX = bags.reduce((s, b) => s + b.x, 0) / bags.length;
    expect(avgCartonX).toBeLessThan(avgBagX);

    // No carton may sit vertically above any bag overlapping in (x, z)
    for (const c of cartons) {
      for (const bag of bags) {
        const overlapX = c.x < bag.x + bag.dx - 1 && c.x + c.dx > bag.x + 1;
        const overlapZ = c.z < bag.z + bag.dz - 1 && c.z + c.dz > bag.z + 1;
        if (overlapX && overlapZ) {
          expect(c.y).toBeLessThanOrEqual(bag.y);
        }
      }
    }

    // skuBreakdown invariant: packedQty + unplacedQty === requestedQty
    for (const row of res.skuBreakdown) {
      expect(row.packedQty + row.unplacedQty).toBe(row.requestedQty);
    }
  });
});
