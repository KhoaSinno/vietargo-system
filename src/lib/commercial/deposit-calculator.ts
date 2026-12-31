/**
 * Pure Deposit, Tax & Bank-Fee Shortfall Calculator for Commercial Documents
 *
 * Uses integer-cent arithmetic to prevent floating-point drift between UI, DB Decimal, .docx, and .pdf.
 *
 * Business rule from ss.md:
 * - PI: flexible deposit (% of total OR fixed rounded USD amount, e.g. $10,000).
 * - CI: finalized from actual loaded tonnage (e.g. $19,000).
 *   Defaults to assuming full deposit received, with explicit "Nhập số thực nhận" override
 *   (e.g. buyer wired $10,000 -> bank deducted $10 -> VietArgo received $9,990 ->
 *    bankFeeShortfall = $10 -> balanceDue = $19,000 - $9,990 = $9,010.00).
 */

export type TaxModeCode = "PERCENT" | "FIXED_AMOUNT";
export type DepositModeCode = "PERCENT" | "FIXED_AMOUNT";

export interface CommercialLineInput {
  quantity: number;
  unitPrice: number;
}

export interface CommercialTotalsInput {
  lines: CommercialLineInput[];
  currency: "USD" | "VND";
  taxMode: TaxModeCode;
  taxValue: number;
  depositMode: DepositModeCode;
  depositRateOrFixed: number;
  /** Optional inherited expected deposit from parent PI (used on CI) */
  inheritedDepositExpected?: number | null;
  overrideDepositActual: boolean;
  depositActualReceived?: number | null;
}

export interface CommercialTotalsResult {
  lineTotals: number[];
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  depositExpectedAmount: number;
  depositEffectiveAmount: number;
  bankFeeShortfall: number;
  balanceDueAmount: number;
}

function roundMoney(val: number, currency: "USD" | "VND"): number {
  const safe = Number.isFinite(val) ? val : 0;
  if (currency === "VND") return Math.round(safe);
  return Math.round(safe * 100) / 100;
}

export function calculateCommercialTotals(
  input: CommercialTotalsInput
): CommercialTotalsResult {
  const { currency } = input;
  const scale = currency === "VND" ? 1 : 100;

  const lineTotals: number[] = [];
  let subtotalScaled = 0;

  for (const line of input.lines) {
    const qty = Number.isFinite(line.quantity) ? Math.max(0, line.quantity) : 0;
    const price = Number.isFinite(line.unitPrice) ? Math.max(0, line.unitPrice) : 0;
    const ltScaled = Math.round(qty * price * scale);
    subtotalScaled += ltScaled;
    lineTotals.push(ltScaled / scale);
  }

  const taxVal = Number.isFinite(input.taxValue) ? Math.max(0, input.taxValue) : 0;
  const taxScaled =
    input.taxMode === "FIXED_AMOUNT"
      ? Math.round(taxVal * scale)
      : Math.round(subtotalScaled * (taxVal / 100));

  const totalScaled = subtotalScaled + taxScaled;

  let depositExpectedScaled = 0;
  if (
    input.inheritedDepositExpected !== undefined &&
    input.inheritedDepositExpected !== null &&
    Number.isFinite(input.inheritedDepositExpected) &&
    input.inheritedDepositExpected >= 0
  ) {
    depositExpectedScaled = Math.round(input.inheritedDepositExpected * scale);
  } else {
    const depVal = Number.isFinite(input.depositRateOrFixed)
      ? Math.max(0, input.depositRateOrFixed)
      : 0;
    depositExpectedScaled =
      input.depositMode === "FIXED_AMOUNT"
        ? Math.round(depVal * scale)
        : Math.round(totalScaled * (depVal / 100));
  }

  const hasValidActual =
    input.overrideDepositActual &&
    input.depositActualReceived !== undefined &&
    input.depositActualReceived !== null &&
    Number.isFinite(input.depositActualReceived) &&
    input.depositActualReceived >= 0;

  const depositEffectiveScaled = hasValidActual
    ? Math.round((input.depositActualReceived as number) * scale)
    : depositExpectedScaled;

  const shortfallScaled = Math.max(0, depositExpectedScaled - depositEffectiveScaled);
  const balanceDueScaled = Math.max(0, totalScaled - depositEffectiveScaled);

  return {
    lineTotals,
    subtotalAmount: roundMoney(subtotalScaled / scale, currency),
    taxAmount: roundMoney(taxScaled / scale, currency),
    totalAmount: roundMoney(totalScaled / scale, currency),
    depositExpectedAmount: roundMoney(depositExpectedScaled / scale, currency),
    depositEffectiveAmount: roundMoney(depositEffectiveScaled / scale, currency),
    bankFeeShortfall: roundMoney(shortfallScaled / scale, currency),
    balanceDueAmount: roundMoney(balanceDueScaled / scale, currency),
  };
}
