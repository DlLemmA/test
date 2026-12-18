// ============================================
// Parcel detail facts — one pure read model for the whole screen.
// The view renders these facts; it never re-derives them itself.
// ============================================

import { byn, kg, t } from "@/core/utils";
import type { CustomerBalance } from "@/features/customers/kernel/domain";
import type { Customer } from "@/features/customers/kernel/domain";
import type { SettlementFacts } from "@/features/parcels/kernel/domain";
import { paymentRead, type PaymentRead } from "@/features/payment/paymentFacts";
import type { ParcelStatement } from "@/features/statements/service";
import {
  itemTrackState,
  type Parcel,
  type ParcelItem,
  type ParcelReadiness,
  type PaymentState,
} from "@/features/parcels/kernel/domain";
import { parcelReadModel } from "@/features/parcels/kernel/presentation/ParcelReadModel";
import {
  ITEM_FORMS,
  TRACK_FORMS,
  type DateBadge,
} from "@/features/parcels/kernel/presentation/ParcelPresentation";

export type ParcelCalculation = {
  remaining: { label: string; value: string; warn: boolean };
  meta: { label: string; value: string }[];
};

export type ParcelDetailFacts = {
  parcel: Parcel;
  items: ParcelItem[];
  customers: Customer[];
  balances: Map<number, CustomerBalance>;
  deliveryByItem: ReadonlyMap<number, number>;
  settlement: SettlementFacts;
  /** The payment module's read model; views ask it instead of re-deriving flags. */
  payment: PaymentRead;
  date: DateBadge;
  trackNumbers: string[];
  /** Track numbers still missing by fact, before the manual confirmation. */
  tracksRemaining: number;
  tracksRemainingText: string;
  calculation: ParcelCalculation;
  unpaidItemsHint: string | null;
  nextStep: string;
  readiness: ParcelReadiness;
  /** Ids the item list needs for its "missing fact" filters and counts. */
  unconfirmedItemIds: ReadonlySet<number>;
  missingWeightItemIds: ReadonlySet<number>;
  shipBlockMessage: string | null;
  finishBlockMessage: string | null;
  finishHint: string | null;
};

/**
 * Build every fact the detail screen needs from one statement and one optional
 * optimistic payment overlay. Pure and in-process: no adapters, no reactive
 * state, no side effects.
 */
export function buildParcelDetailFacts(
  statement: ParcelStatement,
  pendingPayment: PaymentState | null,
): ParcelDetailFacts {
  const payment = paymentRead(statement, pendingPayment);
  const { parcel, items, customers } = statement;
  const balances = payment.balance.byCustomer;
  const settlement = payment.settlement;
  const model = parcelReadModel(parcel, items);
  const { readiness } = model;
  const tracksRemaining = items.reduce((sum, entry) => {
    const { filled, needed } = itemTrackState(entry);
    return sum + Math.max(0, needed - filled);
  }, 0);

  // Finishing is a logistics step: unpaid lines stay as debt, but stay visible.
  const paid = settlement.paidItems;
  const unpaidCount = items.filter((item) => !paid.has(item.id)).length;
  const unpaidItemsHint =
    unpaidCount === 0
      ? null
      : `Не оплачено: ${t(ITEM_FORMS, unpaidCount)}. Долг останется после завершения`;

  const goodsTotal = items.reduce((sum, item) => sum + item.totalPriceBYN, 0);
  const delivery = parcel.shippingCostBYN || 0;
  const boxWeight = parcel.boxWeightG || 0;
  const tariffPerKg = delivery && parcel.boxWeightG ? delivery / (parcel.boxWeightG / 1000) : 0;
  const remainingTotal = Array.from(balances.values()).reduce(
    (sum, balance) => sum + balance.remaining,
    0,
  );

  return {
    parcel,
    items,
    customers,
    balances,
    deliveryByItem: payment.deliveryByItem,
    settlement,
    payment,
    date: model.date,
    trackNumbers: items.flatMap((item) =>
      item.trackNumbers.map((track) => track.trim()).filter(Boolean),
    ),
    tracksRemaining,
    tracksRemainingText:
      tracksRemaining > 0 ? `Осталось: ${t(TRACK_FORMS, tracksRemaining)}` : "Все треки добавлены",
    calculation: {
      remaining: {
        label:
          remainingTotal > 0
            ? "Должны"
            : payment.settlement.deliveryInvoiced
              ? "Оплачено"
              : "Доставка не учтена",
        value: byn(remainingTotal),
        warn: remainingTotal > 0,
      },
      meta: [
        { label: "Позиций", value: String(items.length) },
        { label: "Вес коробки", value: boxWeight > 0 ? `${kg(boxWeight)} кг` : "—" },
        { label: "Товары", value: byn(goodsTotal) },
        { label: "Доставка", value: delivery > 0 ? byn(delivery) : "—" },
        {
          label: "Доставка / вес коробки",
          value: tariffPerKg > 0 ? `${byn(tariffPerKg)}/кг` : "—",
        },
      ],
    },
    unpaidItemsHint,
    nextStep: model.nextStep,
    readiness,
    unconfirmedItemIds: model.unconfirmedItemIds,
    missingWeightItemIds: model.missingWeightItemIds,
    shipBlockMessage: model.shipBlockMessage,
    finishBlockMessage: model.finishBlockMessage,
    finishHint: model.finishHint,
  };
}
