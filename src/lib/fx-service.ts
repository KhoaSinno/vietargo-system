export interface FxRateResult {
  rateVndPerUsd: number;
  source: "VIETCOMBANK" | "OPEN_ER_API" | "FALLBACK";
  fetchedAt: string;
}

const DEFAULT_FALLBACK_RATE = 26110;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

let cachedFx: { data: FxRateResult; expiresAt: number } | null = null;

async function fetchVietcombankUsdSellRate(): Promise<number | null> {
  const res = await fetch(
    "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx",
    { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) }
  );
  if (!res.ok) return null;
  const xml = await res.text();
  // Match <Exrate CurrencyCode="USD" ... Sell="26,110.00" />
  const match = xml.match(/CurrencyCode="USD"[^>]*Sell="([\d,\.]+)"/i);
  if (!match) return null;
  const num = parseFloat(match[1].replace(/,/g, ""));
  return Number.isFinite(num) && num > 15000 && num < 50000 ? Math.round(num) : null;
}

async function fetchOpenErApiUsdVnd(): Promise<number | null> {
  const res = await fetch("https://open.er-api.com/v6/latest/USD", {
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { rates?: { VND?: number } };
  const rate = json?.rates?.VND;
  return typeof rate === "number" && rate > 15000 && rate < 50000 ? Math.round(rate) : null;
}

export async function getLatestUsdVndRate(forceRefresh = false): Promise<FxRateResult> {
  if (!forceRefresh && cachedFx && Date.now() < cachedFx.expiresAt) {
    return cachedFx.data;
  }

  try {
    const vcb = await fetchVietcombankUsdSellRate();
    if (vcb) {
      const data: FxRateResult = {
        rateVndPerUsd: vcb,
        source: "VIETCOMBANK",
        fetchedAt: new Date().toISOString(),
      };
      cachedFx = { data, expiresAt: Date.now() + CACHE_TTL_MS };
      return data;
    }
  } catch {
    // fall through to secondary provider
  }

  try {
    const er = await fetchOpenErApiUsdVnd();
    if (er) {
      const data: FxRateResult = {
        rateVndPerUsd: er,
        source: "OPEN_ER_API",
        fetchedAt: new Date().toISOString(),
      };
      cachedFx = { data, expiresAt: Date.now() + CACHE_TTL_MS };
      return data;
    }
  } catch {
    // fall through to safe fallback
  }

  return {
    rateVndPerUsd: DEFAULT_FALLBACK_RATE,
    source: "FALLBACK",
    fetchedAt: new Date().toISOString(),
  };
}
