// ============================================
// Weight facts — the one pure definition of how much a parcel weighs.
// Balances, copy, item rows and the receiving flow read these numbers;
// zero stays a number here, and each caller decides how to say it.
// ============================================

import type { Parcel } from "./Parcel";
import type { ParcelItem } from "./ParcelItem";
import { deliveryInvoiced } from "./SettlementPolicy";

export type WeightLike = { weightsG: readonly number[] };

/** The one gram sum behind item rows, customer groups, balances and receiving. */
export function sumWeightG(weights: Iterable<number>): number {
  let total = 0;
  for (const weight of weights) total += weight;
  return total;
}

/** One item's weight in grams, across every tracked line. */
export function itemWeightG(item: WeightLike): number {
  return sumWeightG(item.weightsG);
}

/** A customer's goods, an item group or a whole parcel — all the same sum. */
export function itemsWeightG(items: readonly WeightLike[]): number {
  return items.reduce((sum, item) => sum + itemWeightG(item), 0);
}

/**
 * Delivery charged to each item. No invoicing or no known weight means no
 * shares, so every reader agrees on when delivery is — and is not — allocated.
 */
export function deliveryShares(parcel: Parcel, items: readonly ParcelItem[]): Map<number, number> {
  const shares = new Map<number, number>();
  if (!deliveryInvoiced(parcel)) return shares;

  const totalWeightG = itemsWeightG(items);
  if (totalWeightG <= 0) return shares;

  const shippingCostBYN = parcel.shippingCostBYN || 0;
  for (const item of items) {
    shares.set(item.id, (itemWeightG(item) / totalWeightG) * shippingCostBYN);
  }
  return shares;
}
