// Server state for customer detail (read + transform), owned by pinia-colada.
import { computed, type ComputedRef } from "vue";
import { defineQueryOptions, useQuery } from "@pinia/colada";
import { getCustomerStatement } from "@/features/statements/service";
import type { CustomerStatement } from "@/features/statements/service";
import { customerKeys } from "@/core/queryKeys";
import {
  broughtWeight,
  customerLabel,
} from "@/features/customers/kernel/presentation/CustomerPresentation";
import type { Customer, CustomerBalance } from "@/features/customers/kernel/domain";
import { itemWeightG, itemsWeightG, type ParcelItem } from "@/features/parcels/kernel/domain";
import {
  parcelDebtClass,
  parcelDebtLabel,
  type ParcelDebtFacts,
  type ParcelDebtTone,
} from "@/features/parcels/kernel/presentation/ParcelDebt";
import {
  parcelReadModel,
  type ParcelReadModel,
} from "@/features/parcels/kernel/presentation/ParcelReadModel";
import { paymentRead, type PaymentCustomerRead } from "@/features/payment/paymentFacts";
import type { CustomerParcelStatement } from "@/features/statements/service";
export type AsyncPhase = "loading" | "ready" | "error";

export type CustomerItemRead = {
  item: ParcelItem;
  weightG: number;
  deliveryShare: number;
  totalPriceBYN: number;
  paid: boolean;
};

export type CustomerParcelRead = {
  id: number;
  parcel: CustomerParcelStatement["parcel"];
  view: ParcelReadModel;
  debt: ParcelDebtFacts;
  debtLabel: string;
  debtClass: ParcelDebtTone;
  payment: PaymentCustomerRead;
  items: readonly CustomerItemRead[];
  itemsWeightG: number;
};

export type CustomerScreen = {
  customer: Customer;
  label: string;
  autoPaid: boolean;
  balance: CustomerBalance;
  broughtWeight: string | null;
  itemsCount: number;
  parcelsCount: number;
  entries: readonly CustomerParcelRead[];
};

function parcelRead(entry: CustomerParcelStatement, customer: Customer): CustomerParcelRead {
  const read = paymentRead({
    parcel: entry.parcel,
    items: entry.items,
    customers: [customer],
    settlement: entry.settlement,
    balance: entry.balance,
  });
  const payment = read.forCustomer(customer.id);
  const debt: ParcelDebtFacts = {
    remaining: payment.share.remaining,
    autoPaid: payment.autoPaid,
    deliveryInvoiced: payment.deliveryInvoiced,
  };

  return {
    id: entry.parcel.id,
    parcel: entry.parcel,
    view: parcelReadModel(entry.parcel, entry.items),
    debt,
    debtLabel: parcelDebtLabel(debt),
    debtClass: parcelDebtClass(debt),
    payment,
    items: entry.items.map((item) => {
      const itemPayment = read.item(item.id)!;
      return {
        item,
        weightG: itemWeightG(item),
        deliveryShare: itemPayment.deliveryShare,
        totalPriceBYN: itemPayment.totalPriceBYN,
        paid: itemPayment.paid,
      };
    }),
    itemsWeightG: itemsWeightG(entry.items),
  };
}

export function buildScreen(statement: CustomerStatement): CustomerScreen {
  return {
    customer: statement.customer,
    label: customerLabel(statement.customer),
    autoPaid: statement.customer.autoPaid,
    balance: statement.balance,
    broughtWeight: broughtWeight(statement.items),
    itemsCount: statement.items.length,
    parcelsCount: statement.parcels.length,
    entries: statement.parcels.map((entry) => parcelRead(entry, statement.customer)),
  };
}

export type CustomerDetailQuery = {
  data: ReturnType<typeof useQuery<CustomerStatement | null>>["data"];
  status: ReturnType<typeof useQuery<CustomerStatement | null>>["status"];
  refresh: ReturnType<typeof useQuery<CustomerStatement | null>>["refresh"];
  refetch: ReturnType<typeof useQuery<CustomerStatement | null>>["refetch"];
  screen: ComputedRef<CustomerScreen | null>;
  phase: ComputedRef<AsyncPhase>;
  missing: ComputedRef<boolean>;
};

export const customerDetailQuery = (customerId: number) =>
  defineQueryOptions({
    key: customerKeys.detail(customerId),
    query: async () => {
      if (!Number.isInteger(customerId) || customerId <= 0) return null;
      return getCustomerStatement(customerId);
    },
    enabled: Number.isInteger(customerId) && customerId > 0,
  });

export function useCustomerDetailQuery(customerId: number): CustomerDetailQuery {
  const query = useQuery(customerDetailQuery(customerId));

  const screen = computed(() => (query.data.value ? buildScreen(query.data.value) : null));
  const phase = computed<AsyncPhase>(() =>
    query.status.value === "pending"
      ? "loading"
      : query.status.value === "error"
        ? "error"
        : "ready",
  );
  const missing = computed(() => query.data.value === null && query.status.value === "success");

  return {
    data: query.data,
    status: query.status,
    refresh: query.refresh,
    refetch: query.refetch,
    screen,
    phase,
    missing,
  };
}
