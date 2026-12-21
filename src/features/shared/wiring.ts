// ============================================
// Composition root — the only place domain services are wired to adapters.
// ============================================

import { CustomerService } from "@/features/customers/kernel/services/CustomerService";
import { customerRepository, customerWriteStore } from "@/features/customers/kernel/infrastructure";
import { ParcelCommands } from "@/features/parcels/kernel/commands/ParcelCommands";
import { PaymentService } from "@/features/parcels/kernel/services/PaymentService";
import {
  parcelItemRepository,
  parcelRepository,
  parcelWriteStore,
  paymentRepository,
} from "@/features/parcels/kernel/infrastructure";

export const customerService = new CustomerService(customerRepository, customerWriteStore);
export const parcelCommands = new ParcelCommands(
  parcelRepository,
  parcelItemRepository,
  parcelWriteStore,
);
export const paymentService = new PaymentService(
  paymentRepository,
  async () => (await customerService.getAutoPaidCustomer())?.id,
);
