import { describe, expect, it } from "vitest";
import {
  compactBoxesTowardBackWall,
  countOverlappingBoxes,
  hasValidBlockSupport,
  intersects3D,
  pruneDominatedEms,
  subtractCuboidFromEms,
  type Cuboid,
} from "./ems";
import type { PlacedBlock, PlacedBox } from "./types";

describe("EMS 3D geometry primitives", () => {
  it("detects 3D cuboid intersection accurately", () => {
    const a: Cuboid = { x: 0, y: 0, z: 0, l: 1000, h: 1000, w: 1000 };
    const overlapping: Cuboid = { x: 500, y: 500, z: 500, l: 1000, h: 1000, w: 1000 };
    const touching: Cuboid = { x: 1000, y: 0, z: 0, l: 1000, h: 1000, w: 1000 };

    expect(intersects3D(a, overlapping)).toBe(true);
    expect(intersects3D(a, touching)).toBe(false);
  });

  it("splits an EMS around a placed cuboid and anchors Y+ strictly to supported footprint", () => {
    const container: Cuboid = { x: 0, y: 0, z: 0, l: 5000, h: 2500, w: 2350 };
    const placed: Cuboid = { x: 0, y: 0, z: 0, l: 2000, h: 1500, w: 1600 };

    const result = pruneDominatedEms(subtractCuboidFromEms([container], placed, 20));
    expect(result.length).toBe(3);

    // 1. Front (X+): full height & width starting at x = 2000
    expect(result.some((s) => s.x === 2000 && s.l === 3000 && s.w === 2350 && s.h === 2500)).toBe(true);
    // 2. Right (Z+): full length & height starting at z = 1600
    expect(result.some((s) => s.x === 0 && s.z === 1600 && s.w === 750 && s.l === 5000)).toBe(true);
    // 3. Above (Y+): strictly anchored to placed footprint (l = 2000, w = 1600), no overhang!
    expect(result.some((s) => s.x === 0 && s.y === 1500 && s.z === 0 && s.l === 2000 && s.w === 1600 && s.h === 1000)).toBe(true);
  });

  it("enforces per-box >= 85% bottom support and forbids cartons on top of bags", () => {
    const cartonBase: PlacedBlock = {
      blockId: 1,
      skuId: "c1",
      skuName: "Carton",
      color: "#2563eb",
      cargoType: "carton",
      orientationLabel: "upright",
      dx: 500,
      dy: 300,
      dz: 400,
      x: 0,
      y: 0,
      z: 0,
      nx: 2,
      ny: 2,
      nz: 2,
      columns: 4,
      totalBoxes: 8,
      distFromBackWallMm: 0,
    };
    const bagBase: PlacedBlock = {
      ...cartonBase,
      blockId: 2,
      skuId: "b1",
      cargoType: "bag",
      x: 1008,
    };

    // Fully supported carton on carton -> valid
    expect(hasValidBlockSupport(0, 600, 0, 500, 400, 2, 2, "carton", [cartonBase], 4, 0)).toBe(true);

    // Overhanging 3rd column into mid-air -> rejected!
    expect(hasValidBlockSupport(0, 600, 0, 500, 400, 3, 2, "carton", [cartonBase], 4, 0)).toBe(false);

    // Carton resting on top of bag -> rejected!
    expect(hasValidBlockSupport(1008, 600, 0, 500, 400, 2, 2, "carton", [bagBase], 4, 0)).toBe(false);

    // Bag resting on top of bag -> valid
    expect(hasValidBlockSupport(1008, 600, 0, 500, 400, 2, 2, "bag", [bagBase], 4, 0)).toBe(true);
  });

  it("detects overlapping PlacedBoxes", () => {
    const b1: PlacedBox = {
      index: 0, loadOrder: 1, skuId: "s1", skuName: "S1", color: "#000", cargoType: "carton",
      x: 0, y: 0, z: 0, dx: 500, dy: 300, dz: 400, weightKg: 10, orientationLabel: "upright", blockId: 1,
    };
    const b2: PlacedBox = { ...b1, index: 1, x: 504 };
    const b3: PlacedBox = { ...b1, index: 2, x: 400 };

    expect(countOverlappingBoxes([b1, b2])).toBe(0);
    expect(countOverlappingBoxes([b1, b3])).toBe(1);
  });

  it("pushes floor stacks tightly toward the back wall (-X) eliminating internal air gaps", () => {
    const backBox: PlacedBox = {
      index: 0, loadOrder: 1, skuId: "s1", skuName: "S1", color: "#000", cargoType: "carton",
      x: 0, y: 0, z: 0, dx: 600, dy: 300, dz: 400, weightKg: 10, orientationLabel: "upright", blockId: 1,
    };
    const detachedFrontBox: PlacedBox = {
      ...backBox,
      index: 1,
      x: 1200, // 600mm empty air gap behind it!
      blockId: 2,
    };

    const moved = compactBoxesTowardBackWall(
      [backBox, detachedFrontBox],
      4,
      2698,
      2352,
      { l: 178, w: 162, h: 162 },
      true
    );

    expect(moved).toBe(true);
    expect(detachedFrontBox.x).toBe(604); // pushed flush against backBox (600 + 4mm gap)
    expect(countOverlappingBoxes([backBox, detachedFrontBox])).toBe(0);
  });
});
