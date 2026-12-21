import { effectivePaid } from "@/features/parcels/kernel/domain";
import { Payment } from "@/features/parcels/kernel/domain/Payment";
import type { PaymentRepository, PlannedPayment } from "@/features/parcels/kernel/domain/ports";

export type AutoPaidCustomerIdProvider = () => Promise<number | undefined>;

/**
 * One seam for recording payments: lookup, paid-state transitions, batch
 * updates and the auto-paid rule live here. Callers only describe
 * which lines should change; the module resolves the auto-paid customer itself, so
 * no caller can accidentally mark it as unpaid.
 */
export class PaymentService {
  constructor(
    private paymentRepo: PaymentRepository,
    private autoPaidCustomerId: AutoPaidCustomerIdProvider,
  ) {}

  async setItemPaid(
    parcelId: number,
    itemId: number,
    customerId: number,
    paid: boolean,
  ): Promise<Payment> {
    const autoPaidCustomerId = await this.autoPaidCustomerId();
    const payments = await this.paymentRepo.findByParcelAndCustomer(parcelId, customerId);
    const current = payments.find((p) => p.type === "item" && p.itemId === itemId);
    return this.saveItem(current, parcelId, itemId, customerId, paid, autoPaidCustomerId);
  }

  async setShippingPaid(parcelId: number, customerId: number, paid: boolean): Promise<Payment> {
    const autoPaidCustomerId = await this.autoPaidCustomerId();
    const payments = await this.paymentRepo.findByParcelAndCustomer(parcelId, customerId);
    const current = payments.find((p) => p.type === "shipping");
    return this.saveShipping(current, parcelId, customerId, paid, autoPaidCustomerId);
  }

  async toggleItemPayment(parcelId: number, itemId: number, customerId: number): Promise<Payment> {
    const autoPaidCustomerId = await this.autoPaidCustomerId();
    const payments = await this.paymentRepo.findByParcelAndCustomer(parcelId, customerId);
    const current = payments.find((p) => p.type === "item" && p.itemId === itemId);
    return this.saveItem(
      current,
      parcelId,
      itemId,
      customerId,
      !(current?.paid ?? false),
      autoPaidCustomerId,
    );
  }

  async toggleShippingPayment(parcelId: number, customerId: number): Promise<Payment> {
    const autoPaidCustomerId = await this.autoPaidCustomerId();
    const payments = await this.paymentRepo.findByParcelAndCustomer(parcelId, customerId);
    const current = payments.find((p) => p.type === "shipping");
    return this.saveShipping(
      current,
      parcelId,
      customerId,
      !(current?.paid ?? false),
      autoPaidCustomerId,
    );
  }

  /** Set a whole parcel to one paid state instead of toggling each line in turn. */
  async setParcelPayment(
    parcelId: number,
    customerId: number,
    itemIds: number[],
    paid: boolean,
    shipping: boolean,
  ): Promise<Payment[]> {
    const autoPaidCustomerId = await this.autoPaidCustomerId();
    const payments = await this.paymentRepo.findByParcelAndCustomer(parcelId, customerId);
    const effective = effectivePaid(customerId, autoPaidCustomerId, paid);
    const itemPayment = (itemId: number) =>
      payments.find((p) => p.type === "item" && p.itemId === itemId);

    const pending = itemIds.filter((itemId) => (itemPayment(itemId)?.paid ?? false) !== effective);
    const changed = await Promise.all(
      pending.map((itemId) =>
        this.saveItem(itemPayment(itemId), parcelId, itemId, customerId, paid, autoPaidCustomerId),
      ),
    );

    if (shipping) {
      const current = payments.find((p) => p.type === "shipping");
      if ((current?.paid ?? false) !== effective) {
        changed.push(
          await this.saveShipping(current, parcelId, customerId, paid, autoPaidCustomerId),
        );
      }
    }

    return changed;
  }

  /**
   * Plan the auto-paid customer’s payments for a batch that does not exist yet.
   * itemIndex is 1-based so the RPC can resolve the generated item ids.
   */
  planBatchPayments(
    items: Array<{ index: number; customerId: number }>,
    autoPaidCustomerId: number | undefined,
  ): PlannedPayment[] {
    if (autoPaidCustomerId === undefined) return [];
    const now = new Date();
    const paidAt = now.toISOString().split("T")[0];
    const createdAt = now.toISOString();
    return items
      .filter((item) => effectivePaid(item.customerId, autoPaidCustomerId, false))
      .map((item) => ({
        itemIndex: item.index,
        customerId: item.customerId,
        type: "item",
        paid: true,
        paidAt,
        createdAt,
      }));
  }

  /** Record the auto-paid customer’s share of a new batch as paid in one call. */
  async markSelfItemsPaid(
    parcelId: number,
    items: Array<{ id: number; customerId: number }>,
  ): Promise<Payment[]> {
    const autoPaidCustomerId = await this.autoPaidCustomerId();
    if (autoPaidCustomerId === undefined) return [];
    const itemIds = items.filter((item) => item.customerId === autoPaidCustomerId).map((i) => i.id);
    return this.setParcelPayment(parcelId, autoPaidCustomerId, itemIds, true, false);
  }

  private async saveItem(
    current: Payment | undefined,
    parcelId: number,
    itemId: number,
    customerId: number,
    paid: boolean,
    autoPaidCustomerId: number | undefined,
  ): Promise<Payment> {
    const effective = effectivePaid(customerId, autoPaidCustomerId, paid);
    if (current) {
      return current.paid === effective
        ? current
        : this.paymentRepo.save(current.update({ paid: effective }));
    }
    return this.paymentRepo.save(
      Payment.create({ parcelId, customerId, itemId, type: "item", paid: effective }),
    );
  }

  private async saveShipping(
    current: Payment | undefined,
    parcelId: number,
    customerId: number,
    paid: boolean,
    autoPaidCustomerId: number | undefined,
  ): Promise<Payment> {
    const effective = effectivePaid(customerId, autoPaidCustomerId, paid);
    if (current) {
      return current.paid === effective
        ? current
        : this.paymentRepo.save(current.update({ paid: effective }));
    }
    return this.paymentRepo.save(
      Payment.create({ parcelId, customerId, type: "shipping", paid: effective }),
    );
  }
}
