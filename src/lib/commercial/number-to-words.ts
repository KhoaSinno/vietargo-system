/**
 * Pure English & Vietnamese Currency Number-to-Words Converters
 *
 * - Export docs (Quotation / PI / CI / Sales Contract):
 *   "US Dollars twenty thousand and fifty cents only (USD 20,000.50)"
 * - Domestic docs (Bảng Báo giá & Hợp đồng Nguyên tắc):
 *   "Hai mươi triệu đồng chẵn"
 */

const EN_ONES = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];

const EN_TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

const EN_SCALES = ["", "thousand", "million", "billion", "trillion"];

function enUnderThousand(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  if (hundreds > 0) {
    parts.push(`${EN_ONES[hundreds]} hundred`);
  }
  if (rem > 0) {
    if (rem < 20) {
      parts.push(EN_ONES[rem]);
    } else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      parts.push(o > 0 ? `${EN_TENS[t]}-${EN_ONES[o]}` : EN_TENS[t]);
    }
  }
  return parts.join(" ");
}

export function integerToEnglishWords(n: number): string {
  const safe = Math.max(0, Math.floor(n));
  if (safe === 0) return "zero";
  const chunks: string[] = [];
  let rem = safe;
  let scaleIdx = 0;
  while (rem > 0 && scaleIdx < EN_SCALES.length) {
    const chunk = rem % 1000;
    if (chunk > 0) {
      const words = enUnderThousand(chunk);
      chunks.unshift(EN_SCALES[scaleIdx] ? `${words} ${EN_SCALES[scaleIdx]}` : words);
    }
    rem = Math.floor(rem / 1000);
    scaleIdx += 1;
  }
  return chunks.join(" ");
}

export function formatUsdAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function usdToEnglishWords(amount: number, includeNumericSuffix = true): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const totalCents = Math.round(safe * 100);
  const dollars = Math.floor(totalCents / 100);
  const cents = totalCents % 100;

  const dollarWords = integerToEnglishWords(dollars);
  const core =
    cents > 0
      ? `US Dollars ${dollarWords} and ${integerToEnglishWords(cents)} ${cents === 1 ? "cent" : "cents"} only`
      : `US Dollars ${dollarWords} only`;

  if (!includeNumericSuffix) return core;
  return `${core} (USD ${formatUsdAmount(totalCents / 100)})`;
}

// --- Vietnamese Currency Converter ---

const VN_DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
const VN_SCALES = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ"];

function vnReadThreeDigits(n: number, showZeroHundred: boolean): string {
  const hundreds = Math.floor(n / 100);
  const tens = Math.floor((n % 100) / 10);
  const ones = n % 10;
  const parts: string[] = [];

  if (hundreds > 0 || showZeroHundred) {
    parts.push(`${VN_DIGITS[hundreds]} trăm`);
  }
  if (tens > 1) {
    parts.push(`${VN_DIGITS[tens]} mươi`);
    if (ones === 1) parts.push("mốt");
    else if (ones === 4) parts.push("tư");
    else if (ones === 5) parts.push("lăm");
    else if (ones > 0) parts.push(VN_DIGITS[ones]);
  } else if (tens === 1) {
    parts.push("mười");
    if (ones === 5) parts.push("lăm");
    else if (ones > 0) parts.push(VN_DIGITS[ones]);
  } else if (ones > 0) {
    if (hundreds > 0 || showZeroHundred) {
      parts.push("lẻ");
    }
    parts.push(VN_DIGITS[ones]);
  }

  return parts.join(" ");
}

export function vndToVietnameseWords(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  if (safe === 0) return "Không đồng";

  const groups: number[] = [];
  let rem = safe;
  while (rem > 0) {
    groups.push(rem % 1000);
    rem = Math.floor(rem / 1000);
  }

  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const g = groups[i];
    if (g === 0) continue;
    const isMostSignificant = i === groups.length - 1;
    const text = vnReadThreeDigits(g, !isMostSignificant);
    const scale = VN_SCALES[i] || "";
    parts.push(scale ? `${text} ${scale}` : text);
  }

  const raw = `${parts.join(" ")} đồng chẵn`.trim();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}
