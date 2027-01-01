/**
 * Pure Full-Pallet Upsell Advisor for VietArgo Dried Fruit / LCL Orders
 *
 * From ss.md (client requirement):
 * When a buyer orders e.g. 40 cartons and 1 pallet fits 50 cartons, immediately
 * advise sales: "Còn thiếu 10 thùng để đủ 1 pallet chẵn" ("Add 10 more cartons
 * to complete 1 full pallet") so sales can negotiate rounding up to full pallets.
 */

export interface PalletUpsellAdvice {
  cartonsPerFullPallet: number;
  orderedCartons: number;
  fullPallets: number;
  remainderCartons: number;
  cartonsNeededForFullPallet: number;
  fillPctLastPallet: number;
  recommendedTotalCartons: number;
  recommendedTotalPallets: number;
  shouldSuggestUpsell: boolean;
}

export function computePalletUpsellAdvice(params: {
  cartonsPerFullPallet: number;
  orderedCartons: number;
}): PalletUpsellAdvice {
  const cap = Math.max(0, Math.floor(params.cartonsPerFullPallet));
  const qty = Math.max(0, Math.floor(params.orderedCartons));

  if (cap === 0 || qty === 0) {
    return {
      cartonsPerFullPallet: cap,
      orderedCartons: qty,
      fullPallets: 0,
      remainderCartons: 0,
      cartonsNeededForFullPallet: 0,
      fillPctLastPallet: 0,
      recommendedTotalCartons: qty,
      recommendedTotalPallets: 0,
      shouldSuggestUpsell: false,
    };
  }

  const fullPallets = Math.floor(qty / cap);
  const remainderCartons = qty % cap;
  const cartonsNeededForFullPallet = remainderCartons === 0 ? 0 : cap - remainderCartons;
  const fillPctLastPallet =
    remainderCartons === 0 ? 100 : Math.round((remainderCartons / cap) * 100);
  const recommendedTotalCartons = qty + cartonsNeededForFullPallet;
  const recommendedTotalPallets = Math.ceil(qty / cap);

  return {
    cartonsPerFullPallet: cap,
    orderedCartons: qty,
    fullPallets,
    remainderCartons,
    cartonsNeededForFullPallet,
    fillPctLastPallet,
    recommendedTotalCartons,
    recommendedTotalPallets,
    shouldSuggestUpsell: cartonsNeededForFullPallet > 0,
  };
}
