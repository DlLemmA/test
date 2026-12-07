// ============================================
// Customer read — internal use-case of useCustomerDetail. One statement load
// and every screen-ready fact the customer detail view renders. Not public:
// callers cross the controller's seam, not this module's.
// ============================================

import { computed, shallowRef, type ComputedRef, type ShallowRef } from "vue";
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
import type { CustomerParcelStatement, CustomerStatement } from "@/features/statements/service";
import type { AsyncPhase } from "@/features/shared/useAsyncView";
import type { CustomerDetailDeps } from "./CustomerDetailDeps";
import { useCustomerReadQuery } from "./useCustomerReadQuery";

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
  isSelf: boolean;
  balance: CustomerBalance;
  broughtWeight: string | null;
  itemsCount: number;
  parcelsCount: number;
  entries: readonly CustomerParcelRead[];
};

export type CustomerRead = {
  phase: ShallowRef<AsyncPhase>;
  refreshing: ShallowRef<boolean>;
  missing: ShallowRef<boolean>;
  facts: ComputedRef<CustomerScreen | null>;
  refresh(): Promise<void>;
  reload(): void;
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
    isSelf: payment.isSelf,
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

function buildScreen(statement: CustomerStatement): CustomerScreen {
  return {
    customer: statement.customer,
    label: customerLabel(statement.customer),
    isSelf: statement.customer.isSelf,
    balance: statement.balance,
    broughtWeight: broughtWeight(statement.items),
    itemsCount: statement.items.length,
    parcelsCount: statement.parcels.length,
    entries: statement.parcels.map((entry) => parcelRead(entry, statement.customer)),
  };
}

/** Owns the load lifecycle and the screen read model, nothing else. */
export function useCustomerRead(customerId: number, deps: CustomerDetailDeps): CustomerRead {
  const missing = shallowRef(false);
  const query = useCustomerReadQuery(customerId);

  // Wrap the query to match the expected interface
  function refresh(): Promise<void> {
    return query.refresh();
  }

  function reload(): void {
    query.refetch();
  }

  const phase = computed<AsyncPhase>(() =>
    query.status.value === "pending" ? "loading" : query.status.value === "error" ? "error" : "ready",
  );
  const refreshing = shallowRef(false);

  return {
    phase,
    refreshing,
    missing,
    facts: computed(() => (query.data.value ? buildScreen(query.data.value) : null)),
    refresh,
    reload,
  };
}
