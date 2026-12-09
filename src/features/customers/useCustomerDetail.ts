// ============================================
// Customer detail controller — the one screen module for this view. It knows
// deps, not adapters, and exposes named methods; payment toggles are the only
// internal use-case.
// ============================================

import { computed, reactive, shallowRef, type ShallowRef } from "vue";
import type { CustomerDetailDeps } from "./CustomerDetailDeps";
import {
  useCustomerPaymentToggles,
  type CustomerPaymentToggles,
} from "./useCustomerPaymentToggles";
import { buildScreen, type CustomerScreen } from "./useCustomerDetailQuery";
import type { AsyncPhase } from "@/features/shared/types";
import type { CustomerStatement } from "@/features/statements/service";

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
  const loaded = shallowRef<CustomerStatement | null>(null);
  const status = shallowRef<AsyncPhase>("loading");
  const missing = shallowRef(false);

  function fail(message: string, retry: () => void): void {
    feedback.value = { message, retry };
  }

  async function refresh(): Promise<void> {
    if (!Number.isInteger(customerId) || customerId <= 0) {
      deps.navigateToPeople();
      status.value = "ready";
      return;
    }
    const first = status.value !== "ready" && loaded.value === null;
    if (first) status.value = "loading";
    try {
      const statement = await deps.loadStatement(customerId);
      loaded.value = statement;
      missing.value = statement === null;
      status.value = "ready";
    } catch (error) {
      if (first) status.value = "error";
      console.error(error);
    }
  }

  function reload(): void {
    void refresh();
  }

  const screenValue = computed(() => (loaded.value ? buildScreen(loaded.value) : null));

  const toggles = useCustomerPaymentToggles({
    screen: () => screenValue.value,
    deps: deps.payment,
    fail,
    clearFeedback: () => {
      feedback.value = { message: "", retry: null };
    },
    refresh,
    reload,
  });

  function retryFeedback(): void {
    const retry = feedback.value.retry;
    feedback.value = { message: "", retry: null };
    retry?.();
  }

  const screen: CustomerDetailScreen = reactive({
    get facts() {
      return screenValue.value;
    },
    get feedback() {
      return feedback.value;
    },
  });

  return {
    phase: status,
    refreshing: shallowRef(false),
    missing,
    screen,
    refresh,
    reload,
    retryFeedback,
    toggleGoods: toggles.toggleGoods,
    toggleShipping: toggles.toggleShipping,
    toggleItemPayment: toggles.toggleItemPayment,
  };
}
