/* oxlint-disable unicorn/consistent-function-scoping */
import { computed, ref, useId } from "vue";
import { dateLong, formatWeight, itemsWord, money, pieces, statusLabel, type Item } from "./data";
import {
  back,
  cleanRatePerKg,
  customerById,
  customerParcelDebt,
  goodsSummary,
  invoiceRatePerKg,
  itemDeliveryShare,
  itemIsPaid,
  itemTotalBYN,
  itemTotalCNY,
  itemWeight,
  itemsWeightTotal,
  markReceived,
  missingTracks,
  missingWeights,
  nav,
  parcelById,
  parcelCustomerAmount,
  parcelCustomerItems,
  parcelCustomers,
  parcelDebt,
  parcelItemsTotal,
  parcelNextStep,
  paymentOf,
  push,
  requestShipment,
  saveNote,
  shippingShare,
  toggleItemPayment,
  togglePayment,
} from "./store";

export type TimelineStep = { label: string; date?: string; done: boolean };

export function useParcelDetail(id: number) {
  const actionsOpen = ref(false);
  const noteOpen = ref(false);
  const noteText = ref("");
  const noteTitleId = useId();

  const parcel = computed(() => parcelById(id));
  const next = computed(() => parcelNextStep(id));
  const debt = computed(() => parcelDebt(id));
  const itemsTotal = computed(() => parcelItemsTotal(id));
  const customers = computed(() => parcelCustomers(id));
  const required = computed(() =>
    parcelCustomers(id).reduce(
      (sum, customer) =>
        sum +
        parcelCustomerItems(id, customer.id).reduce(
          (subtotal, item) => subtotal + item.quantity,
          0,
        ),
      0,
    ),
  );
  const missingTrackCount = computed(() => missingTracks(id));
  const missingWeightCount = computed(() => missingWeights(id));
  const homeWeightG = computed(() => itemsWeightTotal(id));
  const invoiceRate = computed(() => invoiceRatePerKg(id));
  const cleanRate = computed(() => cleanRatePerKg(id));

  const backLabel = computed(() => {
    const stack = nav.stacks[nav.activeTab];
    const previous = stack[stack.length - 2];
    if (previous?.kind === "customer") {
      return customerById(previous.id)?.name ?? "Заказчик";
    }
    return "Посылки";
  });

  const statusTone = computed(() => {
    switch (parcel.value?.status) {
      case "shipped":
        return "tint";
      case "requested":
      case "received":
        return "warn";
      case "done":
        return "ok";
      default:
        return "";
    }
  });

  const heroLead = computed(() => {
    const p = parcel.value;
    if (!p) return "";
    switch (p.status) {
      case "draft":
        return missingTrackCount.value > 0
          ? `Заполните трек-номера — осталось ${missingTrackCount.value}. После этого посылку можно отправить.`
          : "Все трек-номера заполнены. Отправьте запрос — потом останется дождаться накладной.";
      case "requested":
        return "Отправка запрошена. Внесите стоимость посылки и вес по накладной, когда придут документы.";
      case "shipped":
        return p.shippedAt
          ? `Отправлена ${dateLong(p.shippedAt)}. Отметьте получение, когда коробка приедет.`
          : "Отметьте получение, когда коробка приедет.";
      case "received":
        return missingWeightCount.value > 0
          ? `Взвесьте ${pieces(missingWeightCount.value)} — после этого доставка распределится между заказчиками.`
          : "Все веса внесены. Завершите обработку посылки.";
      case "done":
        return p.completedAt
          ? `Завершена ${dateLong(p.completedAt)}. Товары и доставка распределены между заказчиками.`
          : "Товары и доставка распределены между заказчиками.";
      default:
        return "";
    }
  });

  const dateLine = computed(() => {
    const p = parcel.value;
    if (!p) return "";
    if (p.shippedAt) {
      return p.status === "shipped" ? dateLong(p.shippedAt) : `отправлена ${dateLong(p.shippedAt)}`;
    }
    return `создана ${dateLong(p.createdAt)}`;
  });

  const paidSummary = computed(() => {
    let total = 0;
    let paid = 0;
    for (const customer of customers.value) {
      const goods = goodsSummary(id, customer.id);
      total += goods.itemCount;
      paid += goods.paidCount;
    }
    return {
      total,
      paid,
      allPaid: total > 0 && paid === total,
      partial: paid > 0 && paid < total,
    };
  });

  const timeline = computed<TimelineStep[]>(() => {
    const p = parcel.value;
    if (!p) return [];
    const order: Record<string, number> = {
      draft: 0,
      requested: 1,
      shipped: 2,
      received: 3,
      done: 4,
    };
    const rank = order[p.status] ?? 0;
    return [
      { label: "Черновик", date: p.createdAt, done: true },
      { label: "Запрошена", date: p.shippingRequestedAt, done: rank >= 1 },
      { label: "Отправлена", date: p.shippedAt, done: rank >= 2 },
      { label: "Получена", date: p.receivedAt, done: rank >= 3 },
      { label: "Готова", date: p.completedAt, done: rank >= 4 },
    ];
  });

  function openNote(): void {
    noteText.value = parcel.value?.note ?? "";
    noteOpen.value = true;
  }

  function submitNote(): void {
    saveNote(id, noteText.value);
    noteOpen.value = false;
  }

  function onDeleted(): void {
    back();
  }

  const canEditTracks = computed(() => {
    const status = parcel.value?.status;
    if (status !== "draft" && status !== "requested" && status !== "shipped") return false;
    return next.value.action !== "tracks";
  });

  function openTracks(): void {
    push({ kind: "tracks", id });
  }

  function runPrimary(): void {
    const action = next.value.action;
    if (action === "tracks") push({ kind: "tracks", id });
    else if (action === "process") push({ kind: "process", id });
    else if (action === "ship") requestShipment(id);
    else if (action === "receive") markReceived(id);
  }

  function initial(name: string): string {
    return name.trim().slice(0, 1).toUpperCase();
  }

  function payFor(customerId: number) {
    return paymentOf(id, customerId);
  }

  function goodsFor(customerId: number) {
    return goodsSummary(id, customerId);
  }

  function itemPaid(item: Item): boolean {
    return itemIsPaid(item);
  }

  function toggleItem(itemId: number): void {
    toggleItemPayment(id, itemId);
  }

  function shareFor(customerId: number): number | null {
    return shippingShare(id, customerId);
  }

  function customerUnits(customerId: number): number {
    return parcelCustomerItems(id, customerId).reduce((sum, item) => sum + item.quantity, 0);
  }

  function customerAmount(customerId: number): number {
    return parcelCustomerAmount(id, customerId);
  }

  function customerItems(customerId: number) {
    return parcelCustomerItems(id, customerId);
  }

  function customerDebt(customerId: number): number {
    return customerParcelDebt(id, customerId);
  }

  function customerName(customerId: number): string {
    return customerById(customerId)?.name ?? "";
  }

  function itemTracks(item: { quantity: number; trackNumbers: string[] }): string[] {
    return item.trackNumbers.filter((track) => track.trim().length > 0);
  }

  function itemWeightsLabel(item: { quantity: number; weightsG: number[] }): string {
    if (!item.weightsG.length) return "";
    return `вес ${item.weightsG.slice(0, item.quantity).join(" + ")} г`;
  }

  function customerUnitsLabel(customerId: number): string {
    return itemsWord(customerUnits(customerId));
  }

  function weightText(grams: number | undefined): string {
    return grams ? formatWeight(grams) : "—";
  }

  function rateText(rate: number | null): string {
    return rate == null ? "—" : `${money(rate)}/кг`;
  }

  function itemLanded(item: Item): { goods: number; delivery: number; total: number } | null {
    const share = itemDeliveryShare(id, item.id);
    if (share == null || itemWeight(item) <= 0) return null;
    const goods = itemTotalBYN(item);
    return { goods, delivery: share, total: Math.round((goods + share) * 100) / 100 };
  }

  function itemTotalText(item: Item): string {
    const landed = itemLanded(item);
    return money(landed ? landed.total : itemTotalBYN(item));
  }

  function itemBreakdownText(item: Item): string {
    const landed = itemLanded(item);
    return landed ? `${money(landed.goods)} + ${money(landed.delivery)} доставка` : "";
  }

  function shippingPendingText(): string {
    const p = parcel.value;
    if (!p) return "";
    if (p.shippingCostBYN == null) return "Станет известна после накладной";
    if (homeWeightG.value <= 0) return "После взвешивания дома";
    return "Нет данных для расчёта";
  }

  function statusText(): string {
    return parcel.value ? statusLabel(parcel.value.status) : "";
  }

  function toggle(customerId: number, type: "items" | "shipping"): void {
    togglePayment(id, customerId, type);
  }

  const itemAmount = itemTotalBYN;
  const orderCny = itemTotalCNY;

  return {
    id,
    parcel,
    next,
    debt,
    itemsTotal,
    customers,
    required,
    missingTrackCount,
    missingWeightCount,
    homeWeightG,
    invoiceRate,
    cleanRate,
    backLabel,
    statusTone,
    heroLead,
    timeline,
    dateLine,
    paidSummary,
    actionsOpen,
    noteOpen,
    noteText,
    noteTitleId,
    openNote,
    submitNote,
    onDeleted,
    runPrimary,
    openTracks,
    canEditTracks,
    initial,
    payFor,
    goodsFor,
    itemPaid,
    toggleItem,
    shareFor,
    customerUnits,
    customerAmount,
    customerDebt,
    customerItems,
    customerName,
    itemTracks,
    itemWeightsLabel,
    customerUnitsLabel,
    weightText,
    rateText,
    itemLanded,
    itemTotalText,
    itemBreakdownText,
    shippingPendingText,
    statusText,
    toggle,
    itemAmount,
    orderCny,
  };
}
