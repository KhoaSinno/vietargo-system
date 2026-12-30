import { describe, expect, it } from "vitest";
import { generateNextShipmentCode } from "./shipment-code";

describe("generateNextShipmentCode", () => {
  it("starts at 001 when no codes exist for the year", () => {
    expect(generateNextShipmentCode([], 2026)).toBe("VA-2026-001");
    expect(generateNextShipmentCode(["VA-2025-019"], 2026)).toBe("VA-2026-001");
  });

  it("increments from max numeric suffix even when earlier shipments were deleted", () => {
    const existing = [
      "VA-2026-001",
      "VA-2026-005",
      "VA-2026-DEMO-01",
      "VA-2026-003",
    ];
    expect(generateNextShipmentCode(existing, 2026)).toBe("VA-2026-006");
  });

  it("handles 4-digit sequence rollover cleanly", () => {
    expect(generateNextShipmentCode(["VA-2026-999"], 2026)).toBe("VA-2026-1000");
  });
});
