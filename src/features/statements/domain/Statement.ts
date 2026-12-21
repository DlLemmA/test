// ============================================
// Statement — one set of facts per parcel / per customer.
// Every screen and the Excel export render these facts; none of them
// reassembles balances or payment state on their own.
// ============================================

import {
  customerBalances,
  emptyCustomerBalance,
  sumCustomerBalances,
  type CustomerBalance,
  type CustomerBalanceResult,
} from "@/features/customers/kernel/domain";
import type { Customer } from "@/features/customers/kernel/domain";
import { settlementFacts, type SettlementFacts } from "@/features/parcels/kernel/domain";
import {
  paymentStateFromPayments,
  type Parcel,
  type ParcelItem,
  type Payment,
  type PaymentState,
} from "@/features/parcels/kernel/domain";

/** Everything the statement builder needs; the loader supplies it. */
export interface StatementData {
  customers: Customer[];
  parcels: Parcel[];
  items: ParcelItem[];
  payments: Payment[];
}

/** The single source of truth for one parcel (screen + Excel). */
export interface ParcelStatement {
  parcel: Parcel;
  items: ParcelItem[];
  customers: Customer[];
  balance: CustomerBalanceResult;
  settlement: SettlementFacts;
}

/** One customer's slice of a parcel, with the whole parcel's balance context. */
export interface CustomerParcelStatement {
  parcel: Parcel;
  items: ParcelItem[];
  balance: CustomerBalanceResult;
  settlement: SettlementFacts;
}

/** A customer across every parcel they appear in. */
export interface CustomerStatement {
  customer: Customer;
  items: ParcelItem[];
  parcels: CustomerParcelStatement[];
  balance: CustomerBalance;
  parcelCount: number;
}

/**
 * One indexed slice of the loaded ledger. Filtering and the auto-pay rule happen
 * once here; every builder below reads from this slice.
 */
interface StatementSlice {
  customers: Customer[];
  parcelList: Parcel[];
  parcels: Map<number, Parcel>;
  items: ParcelItem[];
  itemsByParcel: Map<number, ParcelItem[]>;
  paymentsByParcel: Map<number, Payment[]>;
  autoPaidCustomerId?: number;
}

function statementSlice(data: StatementData): StatementSlice {
  const parcels = new Map(data.parcels.map((parcel) => [parcel.id, parcel]));
  const itemsByParcel = new Map<number, ParcelItem[]>();
  const paymentsByParcel = new Map<number, Payment[]>();

  for (const item of data.items) {
    const group = itemsByParcel.get(item.parcelId) ?? [];
    group.push(item);
    itemsByParcel.set(item.parcelId, group);
  }
  for (const payment of data.payments) {
    const group = paymentsByParcel.get(payment.parcelId) ?? [];
    group.push(payment);
    paymentsByParcel.set(payment.parcelId, group);
  }

  return {
    customers: data.customers,
    parcelList: data.parcels,
    parcels,
    items: data.items,
    itemsByParcel,
    paymentsByParcel,
    autoPaidCustomerId: data.customers.find((customer) => customer.autoPaid)?.id,
  };
}

/** The one payment-state → balance → settlement calculation in this module. */
function parcelFacts(input: {
  parcel: Parcel;
  items: ParcelItem[];
  paymentState: PaymentState;
  autoPaidCustomerId?: number;
}): { balance: CustomerBalanceResult; settlement: SettlementFacts } {
  const { parcel, items, paymentState, autoPaidCustomerId } = input;
  return {
    balance: customerBalances({ parcel, items, paymentState, autoPaidCustomerId }),
    settlement: settlementFacts({ parcel, items, paymentState, autoPaidCustomerId }),
  };
}

function factsFromPayments(
  slice: StatementSlice,
  parcel: Parcel,
  items: ParcelItem[],
  payments: Payment[],
) {
  return parcelFacts({
    parcel,
    items,
    paymentState: paymentStateFromPayments(payments),
    autoPaidCustomerId: slice.autoPaidCustomerId,
  });
}

function parcelStatement(
  slice: StatementSlice,
  parcel: Parcel,
  payments: Payment[],
): ParcelStatement {
  return {
    parcel,
    items: slice.itemsByParcel.get(parcel.id) ?? [],
    customers: slice.customers,
    ...factsFromPayments(slice, parcel, slice.itemsByParcel.get(parcel.id) ?? [], payments),
  };
}

export function buildParcelStatement(
  data: StatementData,
  parcelId: number,
): ParcelStatement | null {
  const slice = statementSlice(data);
  const parcel = slice.parcels.get(parcelId);
  if (!parcel) return null;
  return parcelStatement(slice, parcel, slice.paymentsByParcel.get(parcelId) ?? []);
}

/** Every parcel in the ledger with the same facts the detail screen uses. */
export function buildParcelStatements(data: StatementData): ParcelStatement[] {
  const slice = statementSlice(data);
  return data.parcels.map((parcel) =>
    parcelStatement(slice, parcel, slice.paymentsByParcel.get(parcel.id) ?? []),
  );
}

/**
 * Rebuild a statement with an already-decided payment state. Used for an
 * optimistic checkbox update: the same policy and balance math as a fresh
 * load, but without a round trip to Supabase.
 */
export function withPaymentState(
  statement: ParcelStatement,
  paymentState: PaymentState,
): ParcelStatement {
  const autoPaidId = statement.customers.find((customer) => customer.autoPaid)?.id;
  return {
    ...statement,
    ...parcelFacts({
      parcel: statement.parcel,
      items: statement.items,
      paymentState,
      autoPaidCustomerId: autoPaidId,
    }),
  };
}

function customerStatement(slice: StatementSlice, customer: Customer): CustomerStatement {
  const items = slice.items.filter((item) => item.customerId === customer.id);
  const parcels: CustomerParcelStatement[] = [];
  const balances: CustomerBalance[] = [];

  for (const parcel of slice.parcelList) {
    const customerItems = items.filter((item) => item.parcelId === parcel.id);
    if (customerItems.length === 0) continue;

    // Delivery shares are proportional to the whole parcel's weight, while
    // payment state is scoped to one parcel and one customer.
    const parcelItems = slice.itemsByParcel.get(parcel.id) ?? [];
    const payments = (slice.paymentsByParcel.get(parcel.id) ?? []).filter(
      (payment) => payment.customerId === customer.id,
    );
    const facts = factsFromPayments(slice, parcel, parcelItems, payments);
    balances.push(facts.balance.byCustomer.get(customer.id) ?? emptyCustomerBalance());
    parcels.push({ parcel, items: customerItems, ...facts });
  }

  return {
    customer,
    items,
    parcels,
    balance: sumCustomerBalances(balances),
    parcelCount: parcels.length,
  };
}

export function buildCustomerStatement(
  data: StatementData,
  customerId: number,
): CustomerStatement | null {
  const slice = statementSlice(data);
  const customer = slice.customers.find((candidate) => candidate.id === customerId);
  return customer ? customerStatement(slice, customer) : null;
}

export function buildCustomerStatements(data: StatementData): CustomerStatement[] {
  const slice = statementSlice(data);
  return slice.customers.map((customer) => customerStatement(slice, customer));
}
