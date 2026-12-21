// ============================================
// Оплаты read model — the one answer to "paid or not?" for both detail screens.
// It takes a statement slice and an optional overlay; everything else
// (overlay math, checkbox flags, per-item shares, snapshot) stays inside.
// ============================================

import {
  emptyCustomerBalance,
  type Customer,
  type CustomerBalance,
  type CustomerBalanceResult,
} from "@/features/customers/kernel/domain";
import {
  canPayDelivery,
  deliveryInvoiced,
  type Parcel,
  type ParcelItem,
  type PaymentState,
  type SettlementFacts,
} from "@/features/parcels/kernel/domain";
import { withPaymentState, type ParcelStatement } from "@/features/statements/domain/Statement";

export type PaymentSnapshot = {
  paymentState: PaymentState;
  autoPaidCustomerId?: number;
};

type PaymentFactsInput = {
  parcel: Parcel;
  customerId: number;
  autoPaid: boolean;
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

/** Everything the payment read model needs from one statement slice. */
export type PaymentStatementSlice = {
  parcel: Parcel;
  items: ParcelItem[];
  customers: Customer[];
  settlement: SettlementFacts;
  balance: CustomerBalanceResult;
};

export type PaymentItemRead = {
  id: number;
  paid: boolean;
  deliveryShare: number;
  totalPriceBYN: number;
};

/** All checkbox facts plus the money reads behind them, for one customer. */
export type PaymentCustomerRead = PaymentFacts & {
  id: number;
  autoPaid: boolean;
  deliveryInvoiced: boolean;
  itemIds: number[];
  share: CustomerBalance;
  items: readonly PaymentItemRead[];
};

export type PaymentRead = {
  settlement: SettlementFacts;
  balance: CustomerBalanceResult;
  deliveryByItem: ReadonlyMap<number, number>;
  items: readonly PaymentItemRead[];
  forCustomer(customerId: number): PaymentCustomerRead;
  item(itemId: number): PaymentItemRead | null;
  /** Current payment state, shaped for the optimistic write preview. */
  snapshot(): PaymentSnapshot;
};

function deriveFacts(input: PaymentFactsInput): PaymentFacts {
  const { parcel, customerId, autoPaid, itemIds, paidItems, paidDelivery, deliveryOwed } = input;
  const paidCount = itemIds.filter((id) => paidItems.has(id)).length;
  const goodsPaid = itemIds.length > 0 && paidCount === itemIds.length;
  const hasDelivery = deliveryInvoiced(parcel) && deliveryOwed > 0;

  return {
    goodsPaid,
    goodsIndeterminate: !goodsPaid && paidCount > 0,
    hasDelivery,
    deliveryPaid: paidDelivery.has(customerId),
    canPayShipping: canPayDelivery(parcel, autoPaid, deliveryOwed),
    canToggleGoods: !autoPaid,
  };
}

/**
 * Build one read model from a statement slice. The overlay, when present, is
 * applied here with the statement's own policy; the caller never rebuilds a
 * settlement or balance to ask a payment question.
 */
export function paymentRead(
  slice: PaymentStatementSlice,
  pendingPayment: PaymentState | null = null,
): PaymentRead {
  const statement: ParcelStatement = {
    parcel: slice.parcel,
    items: slice.items,
    customers: slice.customers,
    settlement: slice.settlement,
    balance: slice.balance,
  };
  const applied = pendingPayment ? withPaymentState(statement, pendingPayment) : statement;

  function itemRead(item: ParcelItem): PaymentItemRead {
    return {
      id: item.id,
      paid: applied.settlement.paidItems.has(item.id),
      deliveryShare: applied.balance.deliveryByItem.get(item.id) ?? 0,
      totalPriceBYN: item.totalPriceBYN,
    };
  }

  const allItems = applied.items.map(itemRead);
  const byId = new Map(allItems.map((read) => [read.id, read]));

  function forCustomer(customerId: number): PaymentCustomerRead {
    const autoPaid =
      applied.customers.find((customer) => customer.id === customerId)?.autoPaid ?? false;
    const own = applied.items.filter((item) => item.customerId === customerId);
    const share = applied.balance.byCustomer.get(customerId) ?? emptyCustomerBalance();
    const facts = deriveFacts({
      parcel: applied.parcel,
      customerId,
      autoPaid,
      itemIds: own.map((item) => item.id),
      paidItems: applied.settlement.paidItems,
      paidDelivery: applied.settlement.paidDelivery,
      deliveryOwed: share.delivery.owed,
    });

    return {
      id: customerId,
      autoPaid,
      deliveryInvoiced: applied.settlement.deliveryInvoiced,
      itemIds: own.map((item) => item.id),
      share,
      items: own.map(itemRead),
      ...facts,
    };
  }

  return {
    settlement: applied.settlement,
    balance: applied.balance,
    deliveryByItem: applied.balance.deliveryByItem,
    items: allItems,
    forCustomer,
    item: (itemId) => byId.get(itemId) ?? null,
    snapshot() {
      return {
        paymentState: {
          itemPaid: new Map(Array.from(applied.settlement.paidItems, (id) => [id, true] as const)),
          shippingPaid: new Map(
            Array.from(applied.settlement.paidDelivery, (id) => [id, true] as const),
          ),
        },
        autoPaidCustomerId: applied.customers.find((customer) => customer.autoPaid)?.id,
      };
    },
  };
}
