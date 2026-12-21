// ============================================
// Оплаты orchestration — the one seam for optimistic state, writes, quiet
// refetch and feedback. Screens supply writes and copy; they never coordinate
// a payment themselves.
// ============================================

import { getActivePinia } from "pinia";
import { shallowRef, type ShallowRef } from "vue";
import { useMutation } from "@pinia/colada";
import type { ToastType } from "@/core/state";
import { effectivePaid, type PaymentState } from "@/features/parcels/kernel/domain";
import type { PaymentSnapshot } from "./paymentFacts";

export type { PaymentSnapshot } from "./paymentFacts";

export type PaymentWrites = {
  setGoods(
    parcelId: number,
    customerId: number,
    itemIds: number[],
    paid: boolean,
  ): Promise<unknown>;
  setItem(parcelId: number, itemId: number, customerId: number, paid: boolean): Promise<unknown>;
  setShipping(parcelId: number, customerId: number, paid: boolean): Promise<unknown>;
};

export type PaymentCopy = {
  goodsError: string;
  itemError: string;
  shippingError: string;
  goodsSuccess?: (paid: boolean) => string;
  itemSuccess?: (paid: boolean) => string;
  shippingSuccess?: (paid: boolean) => string;
};

export type UsePaymentOptions = {
  writes: PaymentWrites;
  notify: (message: string, type: ToastType) => void;
  fail: (message: string, retry: () => void) => void;
  clearFeedback: () => void;
  refresh: () => Promise<void>;
  reload: () => void;
  copy: PaymentCopy;
  /** Full context for optimistic preview. Omit when no preview is possible. */
  snapshot?: () => PaymentSnapshot | undefined | null;
};

export type PaymentFlow = {
  pendingPayment: ShallowRef<PaymentState | null>;
  setGoods(
    parcelId: number,
    customerId: number,
    itemIds: number[],
    paid: boolean,
  ): Promise<boolean>;
  setItem(parcelId: number, itemId: number, customerId: number, paid: boolean): Promise<boolean>;
  setShipping(parcelId: number, customerId: number, paid: boolean): Promise<boolean>;
};

type Preview = { customerId: number; itemIds: number[]; paid: boolean; shipping: boolean };

export function usePayment(options: UsePaymentOptions): PaymentFlow {
  const pendingPayment = shallowRef<PaymentState | null>(null);

  function preview(input: Preview): void {
    const snapshot = options.snapshot?.();
    if (!snapshot) return;
    const state: PaymentState = {
      itemPaid: new Map(Array.from(snapshot.paymentState.itemPaid)),
      shippingPaid: new Map(Array.from(snapshot.paymentState.shippingPaid)),
    };
    const effective = effectivePaid(input.customerId, snapshot.autoPaidCustomerId, input.paid);
    for (const itemId of input.itemIds) state.itemPaid.set(itemId, effective);
    if (input.shipping) state.shippingPaid.set(input.customerId, effective);
    pendingPayment.value = state;
  }

  async function settle(successMessage?: string): Promise<void> {
    await options.refresh();
    options.clearFeedback();
    if (successMessage) options.notify(successMessage, "success");
  }

  function localMutation<TVars>(config: {
    mutation: (vars: TVars) => Promise<unknown>;
    onMutate: (vars: TVars) => void;
    onSuccess: (data: unknown, vars: TVars) => Promise<void>;
    onError: (error: unknown) => void;
  }) {
    return {
      async mutateAsync(vars: TVars): Promise<unknown> {
        config.onMutate(vars);
        try {
          const data = await config.mutation(vars);
          await config.onSuccess(data, vars);
          return data;
        } catch (error) {
          config.onError(error);
          throw error;
        } finally {
          pendingPayment.value = null;
        }
      },
    };
  }

  const withPinia = Boolean(getActivePinia());

  const goods = (withPinia ? useMutation : (localMutation as unknown as typeof useMutation))({
    mutation: (vars: { parcelId: number; customerId: number; itemIds: number[]; paid: boolean }) =>
      options.writes.setGoods(vars.parcelId, vars.customerId, vars.itemIds, vars.paid),
    onMutate: (vars) => {
      preview({
        customerId: vars.customerId,
        itemIds: vars.itemIds,
        paid: vars.paid,
        shipping: false,
      });
    },
    onSuccess: async (_data, vars) => {
      await settle(options.copy.goodsSuccess?.(vars.paid));
    },
    onError: (error) => {
      options.fail(options.copy.goodsError, options.reload);
      console.error(error);
    },
    onSettled: () => {
      pendingPayment.value = null;
    },
  });

  const item = (withPinia ? useMutation : (localMutation as unknown as typeof useMutation))({
    mutation: (vars: { parcelId: number; itemId: number; customerId: number; paid: boolean }) =>
      options.writes.setItem(vars.parcelId, vars.itemId, vars.customerId, vars.paid),
    onMutate: (vars) => {
      preview({
        customerId: vars.customerId,
        itemIds: [vars.itemId],
        paid: vars.paid,
        shipping: false,
      });
    },
    onSuccess: async (_data, vars) => {
      await settle(options.copy.itemSuccess?.(vars.paid));
    },
    onError: (error) => {
      options.fail(options.copy.itemError, options.reload);
      console.error(error);
    },
    onSettled: () => {
      pendingPayment.value = null;
    },
  });

  const shipping = (withPinia ? useMutation : (localMutation as unknown as typeof useMutation))({
    mutation: (vars: { parcelId: number; customerId: number; paid: boolean }) =>
      options.writes.setShipping(vars.parcelId, vars.customerId, vars.paid),
    onMutate: (vars) => {
      preview({ customerId: vars.customerId, itemIds: [], paid: vars.paid, shipping: true });
    },
    onSuccess: async (_data, vars) => {
      await settle(options.copy.shippingSuccess?.(vars.paid));
    },
    onError: (error) => {
      options.fail(options.copy.shippingError, options.reload);
      console.error(error);
    },
    onSettled: () => {
      pendingPayment.value = null;
    },
  });

  const run = async (task: Promise<unknown>): Promise<boolean> => {
    try {
      await task;
      return true;
    } catch {
      return false;
    }
  };

  return {
    pendingPayment,
    setGoods(parcelId, customerId, itemIds, paid) {
      return run(
        (goods as { mutateAsync: (v: unknown) => Promise<unknown> }).mutateAsync({
          parcelId,
          customerId,
          itemIds,
          paid,
        }),
      );
    },
    setItem(parcelId, itemId, customerId, paid) {
      return run(
        (item as { mutateAsync: (v: unknown) => Promise<unknown> }).mutateAsync({
          parcelId,
          itemId,
          customerId,
          paid,
        }),
      );
    },
    setShipping(parcelId, customerId, paid) {
      return run(
        (shipping as { mutateAsync: (v: unknown) => Promise<unknown> }).mutateAsync({
          parcelId,
          customerId,
          paid,
        }),
      );
    },
  };
}
