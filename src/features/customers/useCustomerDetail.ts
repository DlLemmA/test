// ============================================
// Customer detail controller — the one screen module for this view. It knows
// deps, not adapters, and exposes named methods; payment toggles are the only
// internal use-case.
// ============================================

import { reactive, shallowRef, type ShallowRef } from "vue";
import type { CustomerDetailDeps } from "./CustomerDetailDeps";
import {
  useCustomerPaymentToggles,
  type CustomerPaymentToggles,
} from "./useCustomerPaymentToggles";
import {
  useCustomerDetailQuery,
  type CustomerScreen,
  type AsyncPhase,
} from "./useCustomerDetailQuery";

export type CustomerDetailFeedback = { message: string; retry: (() => void) | null };

export type CustomerDetailScreen = {
  readonly facts: CustomerScreen | null;
  readonly feedback: CustomerDetailFeedback;
};

export type CustomerDetailController = CustomerPaymentToggles & {
  phase: ShallowRef<AsyncPhase>;
  refreshing: ShallowRef<boolean>;
  missing: ShallowRef<boolean>;
  screen: CustomerDetailScreen;
  refresh(): Promise<void>;
  reload(): void;
  retryFeedback(): void;
};

export function useCustomerDetail(
  customerId: number,
  deps: CustomerDetailDeps,
): CustomerDetailController {
  const feedback = shallowRef<CustomerDetailFeedback>({ message: "", retry: null });
  const query = useCustomerDetailQuery(customerId);

  function fail(message: string, retry: () => void): void {
    feedback.value = { message, retry };
  }

  const toggles = useCustomerPaymentToggles({
    screen: () => query.screen.value,
    deps: deps.payment,
    fail,
    clearFeedback: () => {
      feedback.value = { message: "", retry: null };
    },
    refresh: query.refresh,
    reload: query.refetch,
  });

  function retryFeedback(): void {
    const retry = feedback.value.retry;
    feedback.value = { message: "", retry: null };
    retry?.();
  }

  const screen: CustomerDetailScreen = reactive({
    get facts() {
      return query.screen.value;
    },
    get feedback() {
      return feedback.value;
    },
  });

  return {
    phase: query.phase,
    refreshing: shallowRef(false), // pinia-colada handles its own loading
    missing: query.missing,
    screen,
    refresh: query.refresh,
    reload: query.refetch,
    retryFeedback,
    toggleGoods: toggles.toggleGoods,
    toggleShipping: toggles.toggleShipping,
    toggleItemPayment: toggles.toggleItemPayment,
  };
}
