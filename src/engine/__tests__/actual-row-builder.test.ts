import { describe, expect, it } from "vitest";
import { buildActualRowBlocks3D } from "../actual-row-builder";

describe("Phase 11 — Actual Row-by-Row 3D Container Builder", () => {
  it("stacks TOP_FILL small bags directly above BASE bags within the same row", () => {
    const res = buildActualRowBlocks3D({
      containerType: "40HC",
      charcoalNylonWrap: true,
      rows: [
        {
          rowIndex: 1,
          positionNote: "Đầu cont",
          entries: [
            {
              skuLabel: "Than bao 20kg",
              colorHex: "#217d3d",
              qty: 100,
              unitNetWeightKg: 20,
              placement: "BASE",
            },
            {
              skuLabel: "Bao nhỏ 10kg chèn trên",
              colorHex: "#f26b1d",
              qty: 20,
              unitNetWeightKg: 10,
              placement: "TOP_FILL",
            },
          ],
        },
        {
          rowIndex: 2,
          positionNote: "Cửa cont",
          entries: [
            {
              skuLabel: "Than bao 20kg",
              colorHex: "#217d3d",
              qty: 90,
              unitNetWeightKg: 20,
              placement: "BASE",
            },
          ],
        },
      ],
    });

    expect(res.totalRows).toBe(2);
    expect(res.totalQty).toBe(210);
    expect(res.totalNetWeightKg).toBe(100 * 20 + 20 * 10 + 90 * 20);
    expect(res.usableHeightMm).toBe(Math.round(2698 * 0.95)); // -5% charcoal nylon wrap

    const r1Base = res.blocks.find((b) => b.rowIndex === 1 && b.placement === "BASE")!;
    const r1Top = res.blocks.find((b) => b.rowIndex === 1 && b.placement === "TOP_FILL")!;
    const r2Base = res.blocks.find((b) => b.rowIndex === 2 && b.placement === "BASE")!;

    // Row 1 TOP_FILL sits strictly above Row 1 BASE and shares the exact same X slice
    expect(r1Top.x).toBe(r1Base.x);
    expect(r1Top.y - r1Top.heightMm / 2).toBeGreaterThan(r1Base.y + r1Base.heightMm / 2);
    // Row 2 is placed closer to Door End than Row 1
    expect(r2Base.x).toBeGreaterThan(r1Base.x);
    // All blocks stay strictly within usable ceiling height
    expect(r1Top.y + r1Top.heightMm / 2).toBeLessThanOrEqual(res.usableHeightMm);
  });
});
