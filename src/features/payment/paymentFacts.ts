// ============================================
// Оплаты facts — one pure read model shared by the parcel and customer detail
// screens. Both screens used to derive the same goods/delivery flags locally.
// ============================================

import { canPayDelivery, deliveryInvoiced, type Parcel } from "@/features/parcels/kernel/domain";

export type PaymentFactsInput = {
  parcel: Parcel;
  customerId: number;
  isSelf: boolean;
  itemIds: number[];
  paidItems: ReadonlySet<number>;
  paidDelivery: ReadonlySet<number>;
  deliveryOwed: number;
};

export type PaymentFacts = {
  goodsPaid: boolean;
  goodsIndeterminate: boolean;
  hasDelivery: boolean;
  deliveryPaid: boolean;
  canPayShipping: boolean;
  canToggleGoods: boolean;
};

/** Derive every checkbox fact from one statement slice and the settlement policy. */
export function paymentFacts(input: PaymentFactsInput): PaymentFacts {
  const { parcel, customerId, isSelf, itemIds, paidItems, paidDelivery, deliveryOwed } = input;
  const paidCount = itemIds.filter((id) => paidItems.has(id)).length;
  const goodsPaid = itemIds.length > 0 && paidCount === itemIds.length;
  const hasDelivery = deliveryInvoiced(parcel) && deliveryOwed > 0;

  return {
    goodsPaid,
    goodsIndeterminate: !goodsPaid && paidCount > 0,
    hasDelivery,
    deliveryPaid: paidDelivery.has(customerId),
    canPayShipping: canPayDelivery(parcel, isSelf, deliveryOwed),
    canToggleGoods: !isSelf,
  };
}
