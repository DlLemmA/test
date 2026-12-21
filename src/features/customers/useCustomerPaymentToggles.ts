// ============================================
// Customer payment toggles — internal use-case of useCustomerDetail. Owns the
// three statement-specific guards, the payment copy and the one write seam.
// ============================================

import type { PaymentDeps } from "@/features/payment/PaymentDeps";
import { usePayment } from "@/features/payment/usePayment";
import type { CustomerScreen } from "./useCustomerDetailQuery";

export type CustomerPaymentToggles = {
  toggleGoods(parcelId: number, checked: boolean): Promise<boolean>;
  toggleShipping(parcelId: number, checked: boolean): Promise<boolean>;
  toggleItemPayment(parcelId: number, itemId: number, checked: boolean): Promise<boolean>;
};

export type CustomerPaymentTogglesOptions = {
  screen: () => CustomerScreen | null;
  deps: PaymentDeps;
  fail: (message: string, retry: () => void) => void;
  clearFeedback: () => void;
  refresh: () => Promise<void>;
  reload: () => void;
};

export function useCustomerPaymentToggles(
  options: CustomerPaymentTogglesOptions,
): CustomerPaymentToggles {
  const payment = usePayment({
    ...options.deps,
    fail: options.fail,
    clearFeedback: options.clearFeedback,
    refresh: options.refresh,
    reload: options.reload,
    copy: {
      goodsError: "Не удалось изменить оплату товаров",
      itemError: "Не удалось изменить оплату товара",
      shippingError: "Не удалось изменить оплату доставки",
      goodsSuccess: (paid) => (paid ? "Товары оплачены" : "Оплата товаров снята"),
      itemSuccess: (paid) => (paid ? "Товар отмечен как оплаченный" : "Оплата товара снята"),
      shippingSuccess: (paid) => (paid ? "Доставка оплачена" : "Оплата доставки снята"),
    },
  });

  function entryFor(parcelId: number) {
    return options.screen()?.entries.find((entry) => entry.id === parcelId) ?? null;
  }

  return {
    toggleGoods(parcelId, checked) {
      const screen = options.screen();
      const entry = entryFor(parcelId);
      if (!screen || screen.autoPaid || !entry) return Promise.resolve(false);
      return payment.setGoods(
        parcelId,
        screen.customer.id,
        entry.items.map((row) => row.item.id),
        checked,
      );
    },
    toggleShipping(parcelId, checked) {
      const screen = options.screen();
      const entry = entryFor(parcelId);
      if (!screen || screen.autoPaid || !entry?.payment.hasDelivery) return Promise.resolve(false);
      return payment.setShipping(parcelId, screen.customer.id, checked);
    },
    toggleItemPayment(parcelId, itemId, checked) {
      const screen = options.screen();
      if (!screen) return Promise.resolve(false);
      return payment.setItem(parcelId, itemId, screen.customer.id, checked);
    },
  };
}
