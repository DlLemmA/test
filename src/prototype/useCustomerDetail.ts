/* oxlint-disable unicorn/consistent-function-scoping */
import { computed, ref, useId } from "vue";
import { cny, formatWeight, money, type Item, type Parcel } from "./data";
import {
  customerBalance,
  customerById,
  customerParcelDebt,
  customerWeightInParcel,
  db,
  goodsSummary,
  itemTotalBYN,
  parcelCustomerAmount,
  parcelCustomerItems,
  paymentOf,
  push,
  shippingShare,
  togglePayment,
  updateCustomerName,
} from "./store";

export function useCustomerDetail(id: number) {
  const customer = computed(() => customerById(id));
  const balance = computed(() => customerBalance(id));

  const statements = computed<Parcel[]>(() => {
    const ids = new Set(
      db.items.filter((item) => item.customerId === id).map((item) => item.parcelId),
    );
    // oxlint-disable-next-line unicorn/no-array-sort
    return db.parcels.filter((parcel) => ids.has(parcel.id)).sort((a, b) => b.id - a.id);
  });

  const editOpen = ref(false);
  const editTitleId = useId();
  const nameDraft = ref("");
  const nameError = ref("");
  const nameInput = ref<HTMLInputElement | null>(null);

  function initial(name: string): string {
    return name.trim().slice(0, 1).toUpperCase();
  }

  function openParcel(parcelId: number): void {
    push({ kind: "parcel", id: parcelId });
  }

  function itemsFor(parcelId: number): Item[] {
    return parcelCustomerItems(parcelId, id);
  }

  function unitsFor(parcelId: number): number {
    return itemsFor(parcelId).reduce((sum, item) => sum + item.quantity, 0);
  }

  function weightFor(parcelId: number): string {
    const weight = customerWeightInParcel(parcelId, id);
    return weight > 0 ? formatWeight(weight) : "вес —";
  }

  function amountFor(parcelId: number): number {
    return parcelCustomerAmount(parcelId, id);
  }

  function shareFor(parcelId: number): number | null {
    return shippingShare(parcelId, id);
  }

  function debtFor(parcelId: number): number {
    return customerParcelDebt(parcelId, id);
  }

  function payFor(parcelId: number) {
    return paymentOf(parcelId, id);
  }

  function goodsFor(parcelId: number) {
    return goodsSummary(parcelId, id);
  }

  function toggle(parcelId: number, type: "items" | "shipping"): void {
    togglePayment(parcelId, id, type);
  }

  function tracksOf(parcelId: number): string[] {
    return itemsFor(parcelId).flatMap((item) =>
      item.trackNumbers.filter((track) => track.trim().length > 0),
    );
  }

  function itemMeta(item: Item): string {
    const weight = item.weightsG.length
      ? ` · ${item.weightsG.map((grams) => `${grams} г`).join(" + ")}`
      : "";
    return `${item.quantity} шт × ${cny(item.priceCNY)}${weight}`;
  }

  function itemAmountLabel(item: Item): string {
    return money(itemTotalBYN(item));
  }

  function openEdit(): void {
    nameDraft.value = customer.value?.name ?? "";
    nameError.value = "";
    editOpen.value = true;
  }

  function submitEdit(): void {
    const name = nameDraft.value.trim();
    if (!name) {
      nameError.value = "Имя не может быть пустым";
      nameInput.value?.focus();
      return;
    }
    if (
      db.customers.some(
        (entry) => entry.id !== id && entry.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      nameError.value = "Заказчик с таким именем уже есть";
      nameInput.value?.focus();
      return;
    }
    updateCustomerName(id, name);
    editOpen.value = false;
  }

  return {
    customer,
    balance,
    statements,
    editOpen,
    editTitleId,
    nameDraft,
    nameError,
    nameInput,
    initial,
    openParcel,
    itemsFor,
    unitsFor,
    weightFor,
    amountFor,
    shareFor,
    debtFor,
    payFor,
    goodsFor,
    toggle,
    tracksOf,
    itemMeta,
    itemAmountLabel,
    openEdit,
    submitEdit,
  };
}
