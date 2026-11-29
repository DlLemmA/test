// ============================================
// Customer detail adapters — the only place this screen knows concrete reads,
// payment writes and navigation. The view receives seams only.
// ============================================

import { paymentDeps, type PaymentDeps } from "@/features/payment/PaymentDeps";
import { getCustomerStatement } from "@/features/statements/service";
import type { CustomerStatement } from "@/features/statements/service";

export type CustomerDetailDeps = {
  loadStatement(customerId: number): Promise<CustomerStatement | null>;
  payment: PaymentDeps;
  navigateToPeople(): void;
};

export function customerDetailDeps(navigateToPeople: () => void): CustomerDetailDeps {
  return {
    loadStatement: (customerId) => getCustomerStatement(customerId),
    payment: paymentDeps(),
    navigateToPeople,
  };
}
