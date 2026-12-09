// ============================================
// Customer detail controller — the one screen module for this view. It knows
// deps, not adapters, and exposes named methods; payment toggles are the only
// internal use-case.
// ============================================

import { computed, reactive, shallowRef, type ShallowRef } from "vue";
import { useQuery, useQueryCache } from "@pinia/colada";
import { customerKeys, parcelKeys } from "@/core/queryKeys";
import type { CustomerDetailDeps } from "./CustomerDetailDeps";
import {
  useCustomerPaymentToggles,
  type CustomerPaymentToggles,
} from "./useCustomerPaymentToggles";
import { buildScreen, type CustomerScreen } from "./useCustomerDetailQuery";
import type { AsyncPhase } from "@/features/shared/types";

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
  const queryCache = useQueryCache();
  const phase = shallowRef<AsyncPhase>("loading");
  const refreshing = shallowRef(false);
  const missing = shallowRef(false);
  const feedback = reactive<CustomerDetailFeedback>({ message: "", retry: null });

  const validId = Number.isInteger(customerId) && customerId > 0;
  const query = useQuery({
    key: () => customerKeys.detail(customerId),
    query: async () => {
      if (!validId) return null;
      return deps.loadStatement(customerId);
    },
    enabled: false,
  });

  const facts = computed(() => (query.data.value ? buildScreen(query.data.value) : null));
  const screen: CustomerDetailScreen = {
    get facts() {
      return facts.value;
    },
    feedback,
  };

  function clearFeedback(): void {
    feedback.message = "";
    feedback.retry = null;
  }

  async function load(): Promise<void> {
    try {
      await query.refetch();
      if (query.error.value) throw query.error.value;
      missing.value = query.data.value === null;
      if (!missing.value) clearFeedback();
    } catch (error) {
      missing.value = false;
      feedback.message = "Не удалось загрузить заказчика.";
      feedback.retry = reload;
      console.error(error);
    }
  }

  async function refresh(): Promise<void> {
    if (!validId) {
      missing.value = false;
      phase.value = "error";
      deps.navigateToPeople();
      return;
    }
    phase.value = "loading";
    await load();
    phase.value = missing.value ? "error" : "ready";
  }

  async function reload(): Promise<void> {
    if (refreshing.value) return;
    refreshing.value = true;
    clearFeedback();
    await load();
    refreshing.value = false;
  }

  function retryFeedback(): void {
    feedback.retry?.();
  }

  const payment = useCustomerPaymentToggles({
    screen: () => screen.facts,
    deps: deps.payment,
    fail: (message, retry) => {
      feedback.message = message;
      feedback.retry = retry;
    },
    clearFeedback,
    refresh: async () => {
      await Promise.all([
        queryCache.invalidateQueries({ key: customerKeys.root }),
        queryCache.invalidateQueries({ key: parcelKeys.root }),
      ]);
      await load();
    },
    reload: () => void reload(),
  });

  return {
    phase,
    refreshing,
    missing,
    screen,
    refresh,
    reload: () => void reload(),
    retryFeedback,
    ...payment,
  };
}
