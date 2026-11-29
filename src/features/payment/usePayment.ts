// ============================================
// Оплаты orchestration — the one seam for optimistic state, writes, quiet
// refetch and feedback. Screens supply writes and copy; they never coordinate
// a payment themselves.
// ============================================

import { shallowRef, type ShallowRef } from "vue";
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
  /** Present only when a screen can rebuild its facts from a payment overlay. */
  snapshot?: () => PaymentSnapshot | null;
  copy: PaymentCopy;
};

export type PaymentFlow = {
  pendingPayment: ShallowRef<PaymentState | null>;
  /** True when the write succeeded and the refetch completed. */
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
    const effective = effectivePaid(input.customerId, snapshot.selfCustomerId, input.paid);
    for (const itemId of input.itemIds) state.itemPaid.set(itemId, effective);
    if (input.shipping) state.shippingPaid.set(input.customerId, effective);
    pendingPayment.value = state;
  }

  async function run(input: {
    write: () => Promise<unknown>;
    error: string;
    success?: string;
    preview?: Preview;
  }): Promise<boolean> {
    if (input.preview) preview(input.preview);
    try {
      await input.write();
      await options.refresh();
      options.clearFeedback();
      if (input.success) options.notify(input.success, "success");
      return true;
    } catch (error) {
      options.fail(input.error, options.reload);
      console.error(error);
      return false;
    } finally {
      pendingPayment.value = null;
    }
  }

  return {
    pendingPayment,
    setGoods(parcelId, customerId, itemIds, paid) {
      return run({
        write: () => options.writes.setGoods(parcelId, customerId, itemIds, paid),
        error: options.copy.goodsError,
        success: options.copy.goodsSuccess?.(paid),
        preview: { customerId, itemIds, paid, shipping: false },
      });
    },
    setItem(parcelId, itemId, customerId, paid) {
      return run({
        write: () => options.writes.setItem(parcelId, itemId, customerId, paid),
        error: options.copy.itemError,
        success: options.copy.itemSuccess?.(paid),
        preview: { customerId, itemIds: [itemId], paid, shipping: false },
      });
    },
    setShipping(parcelId, customerId, paid) {
      return run({
        write: () => options.writes.setShipping(parcelId, customerId, paid),
        error: options.copy.shippingError,
        success: options.copy.shippingSuccess?.(paid),
        preview: { customerId, itemIds: [], paid, shipping: true },
      });
    },
  };
}
