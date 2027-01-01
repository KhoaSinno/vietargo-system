import { describe, expect, it } from "vitest";
import { fmt, fmtInt, formatDateVN, formatUsd, formatVnd } from "./format";

describe("format helpers", () => {
  it("formats numbers and integers safely", () => {
    expect(fmtInt(12500.6)).toBe("12.501");
    expect(fmtInt(Number.NaN)).toBe("0");
    expect(fmt(12.345, 2)).toContain("12");
    expect(fmt(Number.POSITIVE_INFINITY)).toBe("0");
  });

  it("formats VND and USD amounts cleanly", () => {
    expect(formatVnd(502088848)).toBe("502.088.848");
    expect(formatVnd(Number.NaN)).toBe("0");
    expect(formatUsd(19134.48)).toBe("19,134.48");
    expect(formatUsd(Number.NaN)).toBe("0.00");
  });

  it("formats dates strictly as dd/mm/yyyy", () => {
    expect(formatDateVN(new Date(2026, 0, 5))).toBe("05/01/2026");
    expect(formatDateVN("2026-12-19T00:00:00.000Z")).toMatch(/^\d{2}\/12\/2026$/);
    expect(formatDateVN(null)).toBe("");
    expect(formatDateVN("not-a-date")).toBe("");
  });
});
