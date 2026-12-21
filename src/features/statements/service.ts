// ============================================
// Statement loading — the only place that assembles statement facts.
// Loads only the data each screen needs (no whole-database reads).
// ============================================

import { customerRepository } from "@/features/customers/kernel/infrastructure";
import {
  parcelItemRepository,
  parcelRepository,
  paymentRepository,
} from "@/features/parcels/kernel/infrastructure";
import {
  buildCustomerStatement,
  buildCustomerStatements,
  buildParcelStatement,
  buildParcelStatements,
  type CustomerStatement,
  type ParcelStatement,
  type StatementData,
} from "./domain/Statement";
import type { Customer, CustomerBalance } from "@/features/customers/kernel/domain";
import type { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import {
  customerBalances,
  emptyCustomerBalance,
  sumCustomerBalances,
} from "@/features/customers/kernel/domain";
import { paymentStateFromPayments } from "@/features/parcels/kernel/domain";

export { withPaymentState } from "./domain/Statement";
export type {
  CustomerParcelStatement,
  CustomerStatement,
  ParcelStatement,
} from "./domain/Statement";

/** Row facts for the parcels index — no per-parcel full statement build. */
export interface ParcelListFact {
  parcel: Parcel;
  tracks: string[];
  customerNames: string[];
  /** What every customer still owes in this parcel. */
  remaining: number;
}

/** Row facts for the customers index. */
export interface CustomerListFact {
  customer: Customer;
  items: ParcelItem[];
  parcelCount: number;
  balance: CustomerBalance;
}

export async function getParcelStatement(parcelId: number): Promise<ParcelStatement | null> {
  // One network round trip: the parcel, its items, payments and the small
  // customer table load together instead of waiting for each other.
  const [parcel, items, payments, allCustomers] = await Promise.all([
    parcelRepository.findById(parcelId),
    parcelItemRepository.findByParcelId(parcelId),
    paymentRepository.findByParcelId(parcelId),
    customerRepository.findAll(),
  ]);
  if (!parcel) return null;

  const customerIds = new Set(items.map((item) => item.customerId));
  const customers = allCustomers.filter((customer) => customerIds.has(customer.id));

  return buildParcelStatement({ customers, parcels: [parcel], items, payments }, parcelId);
}

export async function getParcelListFacts(): Promise<ParcelListFact[]> {
  const [parcels, items, customers, payments] = await Promise.all([
    parcelRepository.findAll(),
    parcelItemRepository.findAll(),
    customerRepository.findAll(),
    paymentRepository.findAll(),
  ]);

  const customerNameById = new Map(customers.map((customer) => [customer.id, customer.name]));
  const itemsByParcel = new Map<number, ParcelItem[]>();
  for (const item of items) {
    const group = itemsByParcel.get(item.parcelId) ?? [];
    group.push(item);
    itemsByParcel.set(item.parcelId, group);
  }
  const paymentsByParcel = new Map<number, typeof payments>();
  for (const payment of payments) {
    const group = paymentsByParcel.get(payment.parcelId) ?? [];
    group.push(payment);
    paymentsByParcel.set(payment.parcelId, group);
  }
  const autoPaidCustomerId = customers.find((customer) => customer.autoPaid)?.id;

  return parcels.map((parcel) => {
    const parcelItems = itemsByParcel.get(parcel.id) ?? [];
    const parcelPayments = paymentsByParcel.get(parcel.id) ?? [];
    const balance = customerBalances({
      parcel,
      items: parcelItems,
      paymentState: paymentStateFromPayments(parcelPayments),
      autoPaidCustomerId,
    });
    const names = [...new Set(parcelItems.map((item) => item.customerId))]
      .map((id) => customerNameById.get(id))
      .filter((name): name is string => Boolean(name));

    return {
      parcel,
      tracks: parcelItems.flatMap((item) => item.trackNumbers),
      customerNames: names,
      remaining: balance.totals.remaining,
    };
  });
}

export async function getCustomerStatement(customerId: number): Promise<CustomerStatement | null> {
  // Load the customer, their items and the small customer table together.
  // The parcel slice then loads in one parallel batch, so the whole statement
  // costs two round trips instead of four.
  const [customer, customerItems, allCustomers] = await Promise.all([
    customerRepository.findById(customerId),
    parcelItemRepository.findByCustomerId(customerId),
    customerRepository.findAll(),
  ]);
  if (!customer) return null;
  if (customerItems.length === 0) {
    return buildCustomerStatement(
      { customers: [customer], parcels: [], items: [], payments: [] },
      customerId,
    );
  }

  const parcelIds = [...new Set(customerItems.map((item) => item.parcelId))];
  const [parcels, parcelItems, payments] = await Promise.all([
    parcelRepository.findByIds(parcelIds),
    parcelItemRepository.findByParcelIds(parcelIds),
    paymentRepository.findByParcelIds(parcelIds),
  ]);

  // Every involved customer + the auto-paid customer (that rule affects balances).
  const involvedIds = new Set(parcelItems.map((item) => item.customerId));
  const customers = allCustomers.filter((entry) => involvedIds.has(entry.id) || entry.autoPaid);

  const data: StatementData = { customers, parcels, items: parcelItems, payments };
  return buildCustomerStatement(data, customerId);
}

export async function getCustomerListFacts(): Promise<CustomerListFact[]> {
  const [customers, parcels, items, payments] = await Promise.all([
    customerRepository.findAll(),
    parcelRepository.findAll(),
    parcelItemRepository.findAll(),
    paymentRepository.findAll(),
  ]);

  const autoPaidCustomerId = customers.find((customer) => customer.autoPaid)?.id;
  const itemsByParcel = new Map<number, ParcelItem[]>();
  for (const item of items) {
    const group = itemsByParcel.get(item.parcelId) ?? [];
    group.push(item);
    itemsByParcel.set(item.parcelId, group);
  }
  const paymentsByParcel = new Map<number, typeof payments>();
  for (const payment of payments) {
    const group = paymentsByParcel.get(payment.parcelId) ?? [];
    group.push(payment);
    paymentsByParcel.set(payment.parcelId, group);
  }

  return customers.map((customer) => {
    const customerItems = items.filter((item) => item.customerId === customer.id);
    const parcelIds = new Set<number>();
    const balances: CustomerBalance[] = [];

    for (const parcel of parcels) {
      const inParcel = customerItems.filter((item) => item.parcelId === parcel.id);
      if (inParcel.length === 0) continue;
      parcelIds.add(parcel.id);
      const parcelItems = itemsByParcel.get(parcel.id) ?? [];
      const parcelPayments = (paymentsByParcel.get(parcel.id) ?? []).filter(
        (payment) => payment.customerId === customer.id,
      );
      const balance = customerBalances({
        parcel,
        items: parcelItems,
        paymentState: paymentStateFromPayments(parcelPayments),
        autoPaidCustomerId,
      });
      balances.push(balance.byCustomer.get(customer.id) ?? emptyCustomerBalance());
    }

    return {
      customer,
      items: customerItems,
      parcelCount: parcelIds.size,
      balance: sumCustomerBalances(balances),
    };
  });
}

/** Full statements for all parcels (kept for callers that truly need it). */
export async function getParcelStatements(): Promise<ParcelStatement[]> {
  const [customers, parcels, items, payments] = await Promise.all([
    customerRepository.findAll(),
    parcelRepository.findAll(),
    parcelItemRepository.findAll(),
    paymentRepository.findAll(),
  ]);
  return buildParcelStatements({ customers, parcels, items, payments });
}

export async function getCustomerStatements(): Promise<CustomerStatement[]> {
  const [customers, parcels, items, payments] = await Promise.all([
    customerRepository.findAll(),
    parcelRepository.findAll(),
    parcelItemRepository.findAll(),
    paymentRepository.findAll(),
  ]);
  return buildCustomerStatements({ customers, parcels, items, payments });
}
