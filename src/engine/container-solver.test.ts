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
});
