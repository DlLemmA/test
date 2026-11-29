// ============================================
// Оплаты adapters — the only place this capability knows the concrete write
// module and toast store. Screens receive the seam, not the adapter.
// ============================================

import { toastState, type ToastType } from "@/core/state";
import { paymentService } from "@/features/shared/wiring";
import type { PaymentWrites } from "./usePayment";

export type PaymentDeps = {
  writes: PaymentWrites;
  notify: (message: string, type: ToastType) => void;
};

export function paymentDeps(): PaymentDeps {
  return {
    writes: {
      setGoods: (parcelId, customerId, itemIds, paid) =>
        paymentService.setParcelPayment(parcelId, customerId, itemIds, paid, false),
      setItem: (parcelId, itemId, customerId, paid) =>
        paymentService.setItemPaid(parcelId, itemId, customerId, paid),
      setShipping: (parcelId, customerId, paid) =>
        paymentService.setShippingPaid(parcelId, customerId, paid),
    },
    notify: (message, type) => toastState.add({ message, type }),
  };
}
