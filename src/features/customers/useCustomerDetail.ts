// ============================================
// Customer detail controller — the one screen module for this view. It knows
// deps, not adapters, and exposes named methods; two internal use-cases own
// the read model and the payment toggles behind it.
// ============================================

import { reactive, shallowRef, type ShallowRef } from "vue";
import type { AsyncPhase } from "@/features/shared/useAsyncView";
import type { CustomerDetailDeps } from "./CustomerDetailDeps";
import { useCustomerRead, type CustomerScreen } from "./useCustomerRead";
import {
  useCustomerPaymentToggles,
  type CustomerPaymentToggles,
} from "./useCustomerPaymentToggles";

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
  const read = useCustomerRead(customerId, deps);

  function fail(message: string, retry: () => void): void {
    feedback.value = { message, retry };
  }

  const toggles = useCustomerPaymentToggles({
    screen: () => read.facts.value,
    deps: deps.payment,
    fail,
    clearFeedback: () => {
      feedback.value = { message: "", retry: null };
    },
    refresh: read.refresh,
    reload: read.reload,
  });

  function retryFeedback(): void {
    const retry = feedback.value.retry;
    feedback.value = { message: "", retry: null };
    retry?.();
  }

  const screen: CustomerDetailScreen = reactive({
    get facts() {
      return read.facts.value;
    },
    get feedback() {
      return feedback.value;
    },
  });

  return {
    phase: read.phase,
    refreshing: read.refreshing,
    missing: read.missing,
    screen,
    refresh: read.refresh,
    reload: read.reload,
    retryFeedback,
    toggleGoods: toggles.toggleGoods,
    toggleShipping: toggles.toggleShipping,
    toggleItemPayment: toggles.toggleItemPayment,
  };
}
