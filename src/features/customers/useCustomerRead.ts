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
import {
  emptyCustomerBalance,
  type Customer,
  type CustomerBalance,
} from "@/features/customers/kernel/domain";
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
import { paymentFacts, type PaymentFacts } from "@/features/payment/paymentFacts";
import type { CustomerParcelStatement, CustomerStatement } from "@/features/statements/service";
import { useAsyncView, type AsyncPhase } from "@/features/shared/useAsyncView";
import type { CustomerDetailDeps } from "./CustomerDetailDeps";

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
  payment: PaymentFacts;
  share: CustomerBalance;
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
  const share = entry.balance.byCustomer.get(customer.id) ?? emptyCustomerBalance();
  const debt: ParcelDebtFacts = {
    remaining: share.remaining,
    isSelf: customer.isSelf,
    deliveryInvoiced: entry.settlement.deliveryInvoiced,
  };

  return {
    id: entry.parcel.id,
    parcel: entry.parcel,
    view: parcelReadModel(entry.parcel, entry.items),
    debt,
    debtLabel: parcelDebtLabel(debt),
    debtClass: parcelDebtClass(debt),
    payment: paymentFacts({
      parcel: entry.parcel,
      customerId: customer.id,
      isSelf: customer.isSelf,
      itemIds: entry.items.map((item) => item.id),
      paidItems: entry.settlement.paidItems,
      paidDelivery: entry.settlement.paidDelivery,
      deliveryOwed: share.delivery.owed,
    }),
    share,
    items: entry.items.map((item) => ({
      item,
      weightG: itemWeightG(item),
      deliveryShare: entry.balance.deliveryByItem.get(item.id) ?? 0,
      totalPriceBYN: item.totalPriceBYN,
      paid: entry.settlement.paidItems.has(item.id),
    })),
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

  const asyncView = useAsyncView<CustomerStatement>(
    async () => {
      if (!Number.isInteger(customerId) || customerId <= 0) {
        deps.navigateToPeople();
        return null;
      }
      const statement = await deps.loadStatement(customerId);
      missing.value = !statement;
      return statement;
    },
    (error) => console.error(error),
  );

  return {
    phase: asyncView.phase,
    refreshing: asyncView.refreshing,
    missing,
    facts: computed(() => (asyncView.data.value ? buildScreen(asyncView.data.value) : null)),
    refresh: asyncView.refresh,
    reload: asyncView.reload,
  };
}
