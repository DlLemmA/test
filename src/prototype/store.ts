import { computed, reactive, ref } from "vue";
import {
  TODAY,
  createSeedDb,
  dateLong,
  formatWeight,
  itemsWord,
  paymentKey,
  pieces,
  tracksCount,
  type Customer,
  type Db,
  type Item,
  type Parcel,
  type Payment,
  type ParcelStatus,
  type StatusFilter,
} from "./data";

export const db = reactive<Db>(createSeedDb());

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function cloneDb(): Db {
  return JSON.parse(JSON.stringify(db)) as Db;
}

function restoreDb(snapshot: Db): void {
  db.customers = snapshot.customers;
  db.parcels = snapshot.parcels;
  db.items = snapshot.items;
  db.payments = snapshot.payments;
}

/* ------------------------------------------------------------------ */
/* Undoable toast                                                      */
/* ------------------------------------------------------------------ */

export type ToastState = {
  id: number;
  message: string;
  actionLabel?: string;
  duration: number;
};

export const toast = ref<ToastState | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let toastAction: (() => void) | null = null;
let toastSeq = 0;

function clearToastTimer(): void {
  if (toastTimer !== undefined) {
    clearTimeout(toastTimer);
    toastTimer = undefined;
  }
}

function armToastTimer(): void {
  clearToastTimer();
  const current = toast.value;
  if (!current) return;
  toastTimer = setTimeout(() => {
    if (toast.value?.id === current.id) dismissToast();
  }, current.duration);
}

export function dismissToast(): void {
  clearToastTimer();
  toastAction = null;
  toast.value = null;
}

export function showToast(
  message: string,
  options: { actionLabel?: string; onAction?: () => void; duration?: number } = {},
): void {
  dismissToast();
  const id = ++toastSeq;
  toastAction = options.onAction ?? null;
  toast.value = {
    id,
    message,
    actionLabel: options.actionLabel,
    duration: options.duration ?? 6000,
  };
  armToastTimer();
  const notify = (window as unknown as { ariaNotify?: (text: string) => void }).ariaNotify;
  if (typeof notify === "function") {
    notify(options.actionLabel ? `${message}. Действия доступны.` : message);
  }
}

export function runToastAction(): void {
  const action = toastAction;
  dismissToast();
  action?.();
}

export function pauseToast(): void {
  clearToastTimer();
}

export function resumeToast(): void {
  if (toast.value) armToastTimer();
}

/* ------------------------------------------------------------------ */
/* Navigation                                                          */
/* ------------------------------------------------------------------ */

export type Screen =
  | { kind: "parcels" }
  | { kind: "parcel"; id: number }
  | { kind: "tracks"; id: number }
  | { kind: "process"; id: number }
  | { kind: "people" }
  | { kind: "customer"; id: number };

export type TabKey = "parcels" | "people";

export const nav = reactive<{
  activeTab: TabKey;
  stacks: { parcels: Screen[]; people: Screen[] };
  addOpen: boolean;
  signedIn: boolean;
  direction: "forward" | "back" | "fade";
  addDirection: "up" | "down";
}>({
  activeTab: "parcels",
  stacks: {
    parcels: [{ kind: "parcels" }],
    people: [{ kind: "people" }],
  },
  addOpen: false,
  signedIn: true,
  direction: "fade",
  addDirection: "up",
});

export const currentScreen = computed<Screen>(() => {
  const stack = nav.stacks[nav.activeTab];
  return stack[stack.length - 1] ?? { kind: nav.activeTab };
});

export const tabBarVisible = computed(() => {
  if (!nav.signedIn || nav.addOpen) return false;
  const kind = currentScreen.value.kind;
  return kind === "parcels" || kind === "people" || kind === "parcel" || kind === "customer";
});

export const taskFooterVisible = computed(
  () =>
    nav.addOpen || currentScreen.value.kind === "tracks" || currentScreen.value.kind === "process",
);

export function push(screen: Screen): void {
  nav.direction = "forward";
  nav.stacks[nav.activeTab].push(screen);
}

export function back(): void {
  const stack = nav.stacks[nav.activeTab];
  if (stack.length > 1) {
    nav.direction = "back";
    stack.pop();
  }
}

export function popToRoot(tab: TabKey = nav.activeTab, direction: "back" | "fade" = "back"): void {
  nav.direction = direction;
  nav.activeTab = tab;
  nav.stacks[tab] = [{ kind: tab }];
}

export function switchTab(tab: TabKey): void {
  if (tab === nav.activeTab) {
    if (nav.stacks[tab].length > 1) popToRoot(tab, "back");
    return;
  }
  nav.direction = "fade";
  nav.activeTab = tab;
}

/* ------------------------------------------------------------------ */
/* Wizard state (kept in the store so undo can restore it)             */
/* ------------------------------------------------------------------ */

export type WizardItem = {
  id: number;
  name: string;
  priceCNY: number;
  quantity: number;
};

export type WizardState = {
  step: 1 | 2 | 3;
  customerId: number;
  orderCNY: string;
  orderBYN: string;
  expectedQty: string;
  batchText: string;
  items: WizardItem[];
};

export const wizard = reactive<WizardState>({
  step: 1,
  customerId: 2,
  orderCNY: "",
  orderBYN: "",
  expectedQty: "",
  batchText: "",
  items: [],
});

let wizardItemSeq = 0;

function cloneWizard(): WizardState {
  return JSON.parse(JSON.stringify(wizard)) as WizardState;
}

function restoreWizard(snapshot: WizardState): void {
  wizard.step = snapshot.step;
  wizard.customerId = snapshot.customerId;
  wizard.orderCNY = snapshot.orderCNY;
  wizard.orderBYN = snapshot.orderBYN;
  wizard.expectedQty = snapshot.expectedQty;
  wizard.batchText = snapshot.batchText;
  wizard.items = snapshot.items;
  wizardItemSeq = Math.max(0, ...snapshot.items.map((i) => i.id));
}

export function resetWizard(): void {
  wizard.step = 1;
  wizard.customerId = db.customers.find((c) => !c.autoPaid)?.id ?? db.customers[0]?.id ?? 1;
  wizard.orderCNY = "";
  wizard.orderBYN = "";
  wizard.expectedQty = "";
  wizard.batchText = "";
  wizard.items = [];
  wizardItemSeq = 0;
}

export function openAdd(): void {
  dismissToast();
  resetWizard();
  nav.addOpen = true;
  nav.addDirection = "up";
}

export function closeAdd(): void {
  nav.addOpen = false;
  nav.addDirection = "down";
  resetWizard();
}

export function addWizardItem(name: string, priceCNY: number, quantity: number): void {
  wizard.items.push({ id: ++wizardItemSeq, name, priceCNY, quantity });
}

export function removeWizardItem(id: number): void {
  const index = wizard.items.findIndex((i) => i.id === id);
  if (index < 0) return;
  const [removed] = wizard.items.splice(index, 1);
  if (!removed) return;
  showToast(`Товар «${removed.name}» удалён`, {
    actionLabel: "Отменить",
    onAction: () => {
      wizard.items.splice(index, 0, removed);
    },
  });
}

export function resetPrototype(): void {
  const seed = createSeedDb();
  db.customers = seed.customers;
  db.parcels = seed.parcels;
  db.items = seed.items;
  db.payments = seed.payments;
  dismissToast();
  resetWizard();
  nav.signedIn = true;
  nav.addOpen = false;
  nav.activeTab = "parcels";
  nav.stacks.parcels = [{ kind: "parcels" }];
  nav.stacks.people = [{ kind: "people" }];
  nav.direction = "fade";
}

export function saveWizard(): number | null {
  const customer = customerById(wizard.customerId);
  const orderCNY = Number(wizard.orderCNY.replace(",", "."));
  const orderBYN = Number(wizard.orderBYN.replace(",", "."));
  const expectedQty = Number(wizard.expectedQty);
  if (
    !customer ||
    !wizard.items.length ||
    !Number.isFinite(orderCNY) ||
    orderCNY <= 0 ||
    !Number.isFinite(orderBYN) ||
    orderBYN <= 0 ||
    !Number.isFinite(expectedQty) ||
    expectedQty <= 0
  ) {
    return null;
  }

  const rate = orderBYN / orderCNY;
  const dbBefore = cloneDb();
  const wizBefore = cloneWizard();

  const id = Math.max(0, ...db.parcels.map((p) => p.id)) + 1;
  let itemId = Math.max(0, ...db.items.map((i) => i.id));
  const parcel: Parcel = {
    id,
    status: "draft",
    createdAt: TODAY,
    orderCNY,
    orderBYN,
    expectedQty,
    note: "",
  };
  const newItems: Item[] = wizard.items.map((wi) => ({
    id: ++itemId,
    parcelId: id,
    name: wi.name,
    customerId: customer.id,
    quantity: wi.quantity,
    priceCNY: wi.priceCNY,
    priceBYN: round2(wi.priceCNY * rate),
    trackNumbers: [],
    weightsG: [],
  }));

  db.parcels.unshift(parcel);
  db.items.push(...newItems);
  nav.addOpen = false;
  nav.addDirection = "down";
  nav.activeTab = "parcels";
  nav.stacks.parcels = [{ kind: "parcels" }, { kind: "parcel", id }];
  nav.direction = "fade";
  resetWizard();

  showToast(`Партия №${id} создана`, {
    actionLabel: "Отменить",
    duration: 8000,
    onAction: () => {
      restoreDb(dbBefore);
      restoreWizard(wizBefore);
      nav.stacks.parcels = [{ kind: "parcels" }];
      nav.activeTab = "parcels";
      nav.addOpen = true;
      nav.addDirection = "up";
    },
  });
  return id;
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export function signOut(): void {
  dismissToast();
  nav.signedIn = false;
  nav.addOpen = false;
}

export function enterDemo(): void {
  dismissToast();
  nav.signedIn = true;
  nav.activeTab = "parcels";
  nav.stacks.parcels = [{ kind: "parcels" }];
  nav.stacks.people = [{ kind: "people" }];
  nav.direction = "fade";
}

/* ------------------------------------------------------------------ */
/* Data accessors                                                      */
/* ------------------------------------------------------------------ */

export function parcelById(id: number): Parcel | undefined {
  return db.parcels.find((p) => p.id === id);
}

export function customerById(id: number): Customer | undefined {
  return db.customers.find((c) => c.id === id);
}

export function itemsOfParcel(parcelId: number): Item[] {
  return db.items.filter((i) => i.parcelId === parcelId);
}

export function parcelCustomers(parcelId: number): Customer[] {
  const ids = new Set(itemsOfParcel(parcelId).map((i) => i.customerId));
  return db.customers.filter((c) => ids.has(c.id));
}

export function parcelCustomerItems(parcelId: number, customerId: number): Item[] {
  return itemsOfParcel(parcelId).filter((i) => i.customerId === customerId);
}

export function itemTotalBYN(item: Item): number {
  return round2(item.priceBYN * item.quantity);
}

export function itemTotalCNY(item: Item): number {
  return round2(item.priceCNY * item.quantity);
}

export function itemsTotalBYN(items: Item[]): number {
  return round2(items.reduce((sum, i) => sum + itemTotalBYN(i), 0));
}

export function parcelItemsTotal(parcelId: number): number {
  return itemsTotalBYN(itemsOfParcel(parcelId));
}

export function requiredUnits(parcelId: number): number {
  return itemsOfParcel(parcelId).reduce((sum, i) => sum + i.quantity, 0);
}

export function missingTracks(parcelId: number): number {
  return itemsOfParcel(parcelId).reduce((sum, item) => {
    const filled = item.trackNumbers.filter((t) => t.trim().length > 0).length;
    return sum + Math.max(0, item.quantity - filled);
  }, 0);
}

export function missingWeights(parcelId: number): number {
  return itemsOfParcel(parcelId).reduce(
    (sum, item) => sum + Math.max(0, item.quantity - item.weightsG.length),
    0,
  );
}

export function paymentOf(parcelId: number, customerId: number): Payment {
  const customer = customerById(customerId);
  if (customer?.autoPaid) {
    return {
      paidItemIds: parcelCustomerItems(parcelId, customerId).map((item) => item.id),
      shippingPaid: true,
    };
  }
  return (
    db.payments[paymentKey(parcelId, customerId)] ?? { paidItemIds: [], shippingPaid: false }
  );
}

export function itemIsPaid(item: Item): boolean {
  const customer = customerById(item.customerId);
  if (customer?.autoPaid) return true;
  return paymentOf(item.parcelId, item.customerId).paidItemIds.includes(item.id);
}

export type GoodsSummary = {
  itemCount: number;
  paidCount: number;
  unpaidCount: number;
  allPaid: boolean;
  partial: boolean;
  goodsTotal: number;
  goodsPaid: number;
  goodsDebt: number;
};

export function goodsSummary(parcelId: number, customerId: number): GoodsSummary {
  const items = parcelCustomerItems(parcelId, customerId);
  const payment = paymentOf(parcelId, customerId);
  const paidIds = new Set(payment.paidItemIds);
  let goodsTotal = 0;
  let goodsPaid = 0;
  let paidCount = 0;
  for (const item of items) {
    const amount = itemTotalBYN(item);
    goodsTotal += amount;
    if (paidIds.has(item.id)) {
      goodsPaid += amount;
      paidCount += 1;
    }
  }
  const itemCount = items.length;
  return {
    itemCount,
    paidCount,
    unpaidCount: itemCount - paidCount,
    allPaid: itemCount > 0 && paidCount === itemCount,
    partial: paidCount > 0 && paidCount < itemCount,
    goodsTotal: round2(goodsTotal),
    goodsPaid: round2(goodsPaid),
    goodsDebt: round2(goodsTotal - goodsPaid),
  };
}

export function customerWeightInParcel(parcelId: number, customerId: number): number {
  return parcelCustomerItems(parcelId, customerId).reduce(
    (sum, item) => sum + item.weightsG.slice(0, item.quantity).reduce((a, b) => a + b, 0),
    0,
  );
}

export function shippingShare(parcelId: number, customerId: number): number | null {
  const parcel = parcelById(parcelId);
  const cost = parcel?.shippingCostBYN ?? 0;
  if (!parcel || cost <= 0) return null;
  const items = itemsOfParcel(parcelId);
  if (!items.length) return null;
  // Delivery is spread over the net (home-weighed) goods weight, the same
  // way the production app does: share = item weight / total items weight.
  const totalWeight = itemsWeightTotal(parcelId);
  if (totalWeight <= 0) return null;
  const weight = customerWeightInParcel(parcelId, customerId);
  if (weight <= 0) return null;
  return round2((weight / totalWeight) * cost);
}

export function itemsWeightTotal(parcelId: number): number {
  return itemsOfParcel(parcelId).reduce((sum, item) => sum + itemWeight(item), 0);
}

export function itemWeight(item: Item): number {
  return item.weightsG.slice(0, item.quantity).reduce((sum, grams) => sum + grams, 0);
}

/** Delivery cost per 1 kg of goods net weight — the working allocation rate. */
export function cleanRatePerKg(parcelId: number): number | null {
  const parcel = parcelById(parcelId);
  if (!parcel || (parcel.shippingCostBYN ?? 0) <= 0) return null;
  const weight = itemsWeightTotal(parcelId);
  if (weight <= 0) return null;
  return round2((parcel.shippingCostBYN ?? 0) / (weight / 1000));
}

/** Delivery cost per 1 kg of the parcel weight from the waybill. */
export function invoiceRatePerKg(parcelId: number): number | null {
  const parcel = parcelById(parcelId);
  if (!parcel || (parcel.shippingCostBYN ?? 0) <= 0 || !parcel.weightG) return null;
  return round2((parcel.shippingCostBYN ?? 0) / (parcel.weightG / 1000));
}

export function itemDeliveryShare(parcelId: number, itemId: number): number | null {
  const parcel = parcelById(parcelId);
  if (!parcel || (parcel.shippingCostBYN ?? 0) <= 0) return null;
  const totalWeight = itemsWeightTotal(parcelId);
  if (totalWeight <= 0) return null;
  const item = itemsOfParcel(parcelId).find((entry) => entry.id === itemId);
  if (!item) return null;
  return round2((itemWeight(item) / totalWeight) * (parcel.shippingCostBYN ?? 0));
}

export function parcelCustomerAmount(parcelId: number, customerId: number): number {
  return itemsTotalBYN(parcelCustomerItems(parcelId, customerId));
}

export function customerParcelDebt(parcelId: number, customerId: number): number {
  const customer = customerById(customerId);
  if (!customer || customer.autoPaid) return 0;
  const payment = paymentOf(parcelId, customerId);
  let debt = goodsSummary(parcelId, customerId).goodsDebt;
  const share = shippingShare(parcelId, customerId);
  if (share != null && !payment.shippingPaid) debt += share;
  return round2(debt);
}

export function parcelDebt(parcelId: number): number {
  let debt = 0;
  for (const customer of parcelCustomers(parcelId)) {
    debt += customerParcelDebt(parcelId, customer.id);
  }
  return round2(debt);
}

export function parcelKnownTotal(parcelId: number): number | null {
  const parcel = parcelById(parcelId);
  if (!parcel) return null;
  const items = parcelItemsTotal(parcelId);
  if (parcel.shippingCostBYN == null) return null;
  return round2(items + parcel.shippingCostBYN);
}

export type CustomerBalance = {
  debt: number;
  paid: number;
  units: number;
  parcelsCount: number;
  weight: number;
};

export function customerBalance(customerId: number): CustomerBalance {
  const customer = customerById(customerId);
  const empty: CustomerBalance = { debt: 0, paid: 0, units: 0, parcelsCount: 0, weight: 0 };
  if (!customer) return empty;

  const parcelIds = [
    ...new Set(db.items.filter((i) => i.customerId === customerId).map((i) => i.parcelId)),
  ];

  let debt = 0;
  let paid = 0;
  let units = 0;
  let weight = 0;

  for (const parcelId of parcelIds) {
    const cItems = parcelCustomerItems(parcelId, customerId);
    units += cItems.reduce((sum, i) => sum + i.quantity, 0);
    weight += customerWeightInParcel(parcelId, customerId);

    const payment = paymentOf(parcelId, customerId);
    const goods = goodsSummary(parcelId, customerId);
    paid += goods.goodsPaid;
    debt += goods.goodsDebt;

    const share = shippingShare(parcelId, customerId);
    if (share != null) {
      if (payment.shippingPaid) paid += share;
      else debt += share;
    }
  }

  return {
    debt: round2(debt),
    paid: round2(paid),
    units,
    parcelsCount: parcelIds.length,
    weight,
  };
}

export type NextStep = {
  action: "tracks" | "ship" | "waybill" | "receive" | "process" | "none";
  label: string;
  caption: string;
};

export function parcelNextStep(parcelId: number): NextStep {
  const parcel = parcelById(parcelId);
  if (!parcel) return { action: "none", label: "", caption: "" };
  switch (parcel.status) {
    case "draft": {
      const missing = missingTracks(parcelId);
      if (missing > 0) {
        return {
          action: "tracks",
          label: "Заполнить треки",
          caption: `Осталось ${tracksCount(missing)}`,
        };
      }
      return {
        action: "ship",
        label: "Отправить",
        caption: "Запросим отправку и будем ждать накладную",
      };
    }
    case "requested":
      return {
        action: "waybill",
        label: "Отправлена",
        caption: "Заполните стоимость посылки и вес по накладной",
      };
    case "shipped":
      return {
        action: "receive",
        label: "Отметить получение",
        caption: parcel.shippedAt ? `Отправлена ${dateLong(parcel.shippedAt)}` : "В пути",
      };
    case "received": {
      const missing = missingWeights(parcelId);
      return {
        action: "process",
        label: "Обработать посылку",
        caption: missing > 0 ? `Осталось взвесить ${pieces(missing)}` : "Все веса внесены",
      };
    }
    case "done":
      return {
        action: "none",
        label: "Посылка готова",
        caption: parcel.completedAt
          ? `Завершена ${dateLong(parcel.completedAt)}`
          : "Расчёты готовы",
      };
  }
}

export function parcelListHint(parcelId: number): string {
  const parcel = parcelById(parcelId);
  if (!parcel) return "";
  switch (parcel.status) {
    case "draft": {
      const missing = missingTracks(parcelId);
      return missing > 0 ? `Осталось ${tracksCount(missing)}` : "Готов к отправке";
    }
    case "requested":
      return "Ждём накладную";
    case "shipped":
      return "Ждёт получения";
    case "received": {
      const missing = missingWeights(parcelId);
      return missing > 0 ? `Осталось взвесить ${pieces(missing)}` : "Можно завершить";
    }
    case "done":
      return "Завершена";
  }
}

export function filterParcels(filter: StatusFilter, query: string): Parcel[] {
  const q = query.trim().toLowerCase();
  return (
    db.parcels
      .filter((p) => (filter === "all" ? true : p.status === filter))
      .filter((p) => {
        if (!q) return true;
        if (
          `посылка №${p.id}`.includes(q) ||
          String(p.id).includes(q) ||
          p.note.toLowerCase().includes(q)
        ) {
          return true;
        }
        return itemsOfParcel(p.id).some(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.trackNumbers.some((t) => t.toLowerCase().includes(q)),
        );
      })
      // oxlint-disable-next-line unicorn/no-array-sort
      .sort((a, b) => {
        // Same order as the current app: shipped parcels by their shipping
        // date, unsent ones below by creation date.
        const ad = a.shippedAt ? Date.parse(a.shippedAt) : 0;
        const bd = b.shippedAt ? Date.parse(b.shippedAt) : 0;
        if (bd !== ad) return bd - ad;
        const created = Date.parse(b.createdAt) - Date.parse(a.createdAt);
        if (created !== 0) return created;
        return b.id - a.id;
      })
  );
}

export function parcelTracksText(parcelId: number): string {
  return itemsOfParcel(parcelId)
    .flatMap((item) => item.trackNumbers.filter((t) => t.trim().length > 0))
    .join("\n");
}

export function customerMeta(customerId: number): string {
  const balance = customerBalance(customerId);
  const parts = [
    itemsWord(balance.units),
    `${balance.parcelsCount} ${balance.parcelsCount === 1 ? "посылка" : balance.parcelsCount >= 2 && balance.parcelsCount <= 4 ? "посылки" : "посылок"}`,
  ];
  if (balance.weight > 0) parts.push(`привезено ${formatWeight(balance.weight)}`);
  return parts.join(" · ");
}

/* ------------------------------------------------------------------ */
/* Mutations                                                           */
/* ------------------------------------------------------------------ */

export function togglePayment(
  parcelId: number,
  customerId: number,
  type: "items" | "shipping",
): void {
  const customer = customerById(customerId);
  if (!customer || customer.autoPaid) return;
  const before = cloneDb();
  const key = paymentKey(parcelId, customerId);
  const existing = db.payments[key];
  const current: Payment = existing
    ? { paidItemIds: [...existing.paidItemIds], shippingPaid: existing.shippingPaid }
    : { paidItemIds: [], shippingPaid: false };
  let wasPaid = current.shippingPaid;
  if (type === "items") {
    const ids = parcelCustomerItems(parcelId, customerId).map((item) => item.id);
    wasPaid = ids.length > 0 && ids.every((id) => current.paidItemIds.includes(id));
    if (wasPaid) {
      current.paidItemIds = current.paidItemIds.filter((id) => !ids.includes(id));
    } else {
      current.paidItemIds = [...new Set([...current.paidItemIds, ...ids])];
    }
  } else {
    current.shippingPaid = !wasPaid;
  }
  db.payments[key] = current;

  const doneMessage = type === "items" ? "Товары оплачены" : "Доставка оплачена";
  const undoneMessage = type === "items" ? "Оплата товаров снята" : "Оплата доставки снята";
  showToast(`${wasPaid ? undoneMessage : doneMessage} · ${customer.name}`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function toggleItemPayment(parcelId: number, itemId: number): void {
  const item = db.items.find((entry) => entry.id === itemId && entry.parcelId === parcelId);
  if (!item) return;
  const customer = customerById(item.customerId);
  if (!customer || customer.autoPaid) return;
  const before = cloneDb();
  const key = paymentKey(parcelId, item.customerId);
  const existing = db.payments[key];
  const current: Payment = existing
    ? { paidItemIds: [...existing.paidItemIds], shippingPaid: existing.shippingPaid }
    : { paidItemIds: [], shippingPaid: false };
  const wasPaid = current.paidItemIds.includes(itemId);
  if (wasPaid) current.paidItemIds = current.paidItemIds.filter((id) => id !== itemId);
  else current.paidItemIds.push(itemId);
  db.payments[key] = current;
  showToast(`${wasPaid ? "Оплата снята" : "Товар оплачен"} · ${item.name}`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function requestShipment(parcelId: number): void {
  const parcel = parcelById(parcelId);
  if (!parcel || parcel.status !== "draft" || missingTracks(parcelId) > 0) return;
  const before = cloneDb();
  parcel.status = "requested";
  parcel.shippingRequestedAt = TODAY;
  showToast("Отправка запрошена · Ждём накладную", {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function cancelShipmentRequest(parcelId: number): void {
  const parcel = parcelById(parcelId);
  if (!parcel || parcel.status !== "requested") return;
  const before = cloneDb();
  parcel.status = "draft";
  delete parcel.shippingRequestedAt;
  showToast("Запрос отправки отменён", {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function completeShipment(parcelId: number, cost: number, weightG: number): void {
  const parcel = parcelById(parcelId);
  if (!parcel || parcel.status !== "requested") return;
  const before = cloneDb();
  parcel.shippingCostBYN = round2(cost);
  parcel.weightG = Math.round(weightG);
  parcel.weightSource = "invoice";
  parcel.status = "shipped";
  parcel.shippedAt = TODAY;
  showToast(`Посылка №${parcelId} отправлена`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function saveShipping(parcelId: number, cost: number, weightG: number): void {
  const parcel = parcelById(parcelId);
  if (!parcel) return;
  const before = cloneDb();
  parcel.shippingCostBYN = round2(cost);
  parcel.weightG = Math.round(weightG);
  parcel.weightSource = "invoice";
  showToast("Доставка и вес сохранены", {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export type PhotoKind = "order" | "waybill" | "inventory";

export function addParcelPhoto(parcelId: number, kind: PhotoKind, url: string): void {
  const parcel = parcelById(parcelId);
  if (!parcel) return;
  const before = cloneDb();
  if (kind === "order") parcel.orderPhoto = url;
  else if (kind === "waybill") parcel.waybillPhoto = url;
  else parcel.inventoryPhotos = [...(parcel.inventoryPhotos ?? []), url];
  const label = kind === "order" ? "Фото заказа" : kind === "waybill" ? "Накладная" : "Опись";
  showToast(`${label}: фото добавлено`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function setParcelPhoto(
  parcelId: number,
  kind: PhotoKind,
  url: string,
  index?: number,
): void {
  const parcel = parcelById(parcelId);
  if (!parcel) return;
  const before = cloneDb();
  let added = false;
  if (kind === "order") {
    added = !parcel.orderPhoto;
    parcel.orderPhoto = url;
  } else if (kind === "waybill") {
    added = !parcel.waybillPhoto;
    parcel.waybillPhoto = url;
  } else {
    const photos = [...(parcel.inventoryPhotos ?? [])];
    if (index == null) {
      added = true;
      photos.push(url);
    } else photos[index] = url;
    parcel.inventoryPhotos = photos;
  }
  const label = kind === "order" ? "Фото заказа" : kind === "waybill" ? "Накладная" : "Опись";
  showToast(`${label}: фото ${added ? "добавлено" : "обновлено"}`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function removeParcelPhoto(parcelId: number, kind: PhotoKind, index = 0): void {
  const parcel = parcelById(parcelId);
  if (!parcel) return;
  const before = cloneDb();
  if (kind === "order") delete parcel.orderPhoto;
  else if (kind === "waybill") delete parcel.waybillPhoto;
  else parcel.inventoryPhotos = (parcel.inventoryPhotos ?? []).filter((_, i) => i !== index);
  const label = kind === "order" ? "Фото заказа" : kind === "waybill" ? "Накладная" : "Опись";
  showToast(`${label}: фото удалено`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function markReceived(parcelId: number): void {
  const parcel = parcelById(parcelId);
  if (!parcel || parcel.status !== "shipped") return;
  const before = cloneDb();
  parcel.status = "received";
  parcel.receivedAt = TODAY;
  showToast(`Посылка №${parcelId} получена`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function saveTracks(
  parcelId: number,
  values: Array<{ itemId: number; index: number; track: string }>,
): void {
  const before = cloneDb();
  for (const item of itemsOfParcel(parcelId)) {
    const tracks = Array.from({ length: item.quantity }, (_, index) => {
      const entry = values.find((v) => v.itemId === item.id && v.index === index);
      return (entry?.track ?? "").trim().toUpperCase();
    });
    item.trackNumbers = tracks;
  }
  showToast("Трек-номера сохранены", {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function saveWeight(
  parcelId: number,
  itemId: number,
  unitIndex: number,
  weightG: number,
): void {
  const parcel = parcelById(parcelId);
  const item = db.items.find((i) => i.id === itemId);
  if (!parcel || !item) return;
  const before = cloneDb();
  const nextWeights = [...item.weightsG];
  nextWeights[unitIndex] = weightG;
  item.weightsG = nextWeights;
  const finished = missingWeights(parcelId) === 0;
  if (finished && parcel.status === "received") {
    parcel.status = "done";
    parcel.completedAt = TODAY;
  }
  showToast(finished ? `Посылка №${parcelId} обработана` : "Вес сохранён", {
    actionLabel: "Отменить",
    duration: finished ? 8000 : 6000,
    onAction: () => restoreDb(before),
  });
}

export function saveWeightsBatch(
  parcelId: number,
  entries: Array<{ itemId: number; index: number; weightG: number }>,
): void {
  const parcel = parcelById(parcelId);
  if (!parcel) return;
  const before = cloneDb();
  for (const entry of entries) {
    const item = db.items.find((i) => i.id === entry.itemId);
    if (!item) continue;
    const nextWeights = [...item.weightsG];
    nextWeights[entry.index] = entry.weightG;
    item.weightsG = nextWeights;
  }
  const finished = missingWeights(parcelId) === 0;
  if (finished && parcel.status === "received") {
    parcel.status = "done";
    parcel.completedAt = TODAY;
  }
  showToast(finished ? `Посылка №${parcelId} обработана` : "Веса сохранены", {
    actionLabel: "Отменить",
    duration: finished ? 8000 : 6000,
    onAction: () => restoreDb(before),
  });
}

export function deleteParcel(parcelId: number): void {
  const before = cloneDb();
  db.parcels = db.parcels.filter((p) => p.id !== parcelId);
  db.items = db.items.filter((i) => i.parcelId !== parcelId);
  for (const key of Object.keys(db.payments)) {
    if (key.startsWith(`${parcelId}:`)) delete db.payments[key];
  }
  showToast(`Посылка №${parcelId} удалена`, {
    actionLabel: "Отменить",
    duration: 8000,
    onAction: () => restoreDb(before),
  });
}

export function saveNote(parcelId: number, note: string): void {
  const parcel = parcelById(parcelId);
  if (!parcel) return;
  const before = cloneDb();
  parcel.note = note.trim();
  showToast("Заметка сохранена", {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export function addCustomer(name: string, autoPaid: boolean): number {
  const before = cloneDb();
  const id = Math.max(0, ...db.customers.map((c) => c.id)) + 1;
  db.customers.push({ id, name: name.trim(), autoPaid });
  showToast(`Заказчик «${name.trim()}» добавлен`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
  return id;
}

export type ReassignImpact = {
  fromName: string;
  toName: string;
  count: number;
  resetsPayments: boolean;
  paidMovedCount: number;
  sourceShippingPaid: boolean;
  targetShippingPaid: boolean;
  autoPaidToUnpaid: boolean;
  sourceAutoPaid: boolean;
  targetAutoPaid: boolean;
  sourceKeepsItems: boolean;
};

export function reassignImpact(
  parcelId: number,
  fromId: number,
  toId: number,
): ReassignImpact | null {
  const parcel = parcelById(parcelId);
  const source = customerById(fromId);
  const target = customerById(toId);
  if (!parcel || !source || !target || fromId === toId) return null;
  const items = parcelCustomerItems(parcelId, fromId);
  if (!items.length) return null;
  const movedIds = new Set(items.map((item) => item.id));
  const sourcePayment = source.autoPaid ? null : paymentOf(parcelId, fromId);
  const targetPayment = target.autoPaid ? null : paymentOf(parcelId, toId);
  const autoPaidToUnpaid = source.autoPaid && !target.autoPaid;
  const paidMovedCount = source.autoPaid
    ? target.autoPaid
      ? 0
      : items.length
    : items.filter((item) => sourcePayment?.paidItemIds.includes(item.id)).length;
  const sourceShippingPaid = !source.autoPaid && Boolean(sourcePayment?.shippingPaid);
  const targetShippingPaid = !target.autoPaid && Boolean(targetPayment?.shippingPaid);
  const sourceKeepsItems = db.items.some(
    (item) => item.parcelId === parcelId && item.customerId === fromId && !movedIds.has(item.id),
  );
  return {
    fromName: source.name,
    toName: target.name,
    count: items.length,
    resetsPayments: paidMovedCount > 0 || sourceShippingPaid || targetShippingPaid,
    paidMovedCount,
    sourceShippingPaid,
    targetShippingPaid,
    autoPaidToUnpaid,
    sourceAutoPaid: source.autoPaid,
    targetAutoPaid: target.autoPaid,
    sourceKeepsItems,
  };
}

/**
 * Reassign saved items of one customer to another. Per-item payments moved
 * with the items are reset, and delivery payments of the two affected
 * customers are reset because their weight shares change. Existing paid items
 * that stay with either customer are untouched, as are all other customers.
 * An autoPaid target stays auto-paid. Callers confirm when resetsPayments is
 * true; undo restores everything through the toast action.
 */
export function reassignParcelCustomer(parcelId: number, fromId: number, toId: number): boolean {
  const impact = reassignImpact(parcelId, fromId, toId);
  const source = customerById(fromId);
  const target = customerById(toId);
  if (!impact || !source || !target) return false;
  const before = cloneDb();
  const movedIds = new Set(parcelCustomerItems(parcelId, fromId).map((item) => item.id));
  for (const item of db.items) {
    if (item.parcelId === parcelId && item.customerId === fromId) item.customerId = toId;
  }

  const sourceKey = paymentKey(parcelId, fromId);
  if (source.autoPaid) {
    delete db.payments[sourceKey];
  } else {
    const sourcePayment = db.payments[sourceKey];
    if (sourcePayment) {
      sourcePayment.paidItemIds = sourcePayment.paidItemIds.filter((id) => !movedIds.has(id));
      if (impact.sourceKeepsItems) sourcePayment.shippingPaid = false;
      if (!impact.sourceKeepsItems) {
        delete db.payments[sourceKey];
      } else if (!sourcePayment.shippingPaid && sourcePayment.paidItemIds.length === 0) {
        delete db.payments[sourceKey];
      }
    }
  }

  const targetKey = paymentKey(parcelId, toId);
  if (target.autoPaid) {
    // Auto-paid customers never carry stored unpaid flags: stays auto-paid.
    delete db.payments[targetKey];
  } else {
    const targetPayment = db.payments[targetKey];
    if (targetPayment) {
      targetPayment.paidItemIds = targetPayment.paidItemIds.filter((id) => !movedIds.has(id));
      if (impact.targetShippingPaid) targetPayment.shippingPaid = false;
      if (targetPayment.paidItemIds.length === 0 && !targetPayment.shippingPaid) {
        delete db.payments[targetKey];
      }
    }
  }

  const base = `Товары переданы: ${source.name} → ${target.name}`;
  const suffix = impact.resetsPayments
    ? " · оплаты сброшены"
    : target.autoPaid
      ? " · автооплата"
      : "";
  showToast(`${base}${suffix}`, {
    actionLabel: "Отменить",
    duration: 8000,
    onAction: () => restoreDb(before),
  });
  return true;
}

export function updateCustomerName(customerId: number, name: string): void {
  const customer = customerById(customerId);
  if (!customer) return;
  const before = cloneDb();
  const previous = customer.name;
  customer.name = name.trim();
  showToast(`Имя изменено: ${previous} → ${customer.name}`, {
    actionLabel: "Отменить",
    onAction: () => restoreDb(before),
  });
}

export async function copyParcelTracks(parcelId: number): Promise<void> {
  const text = parcelTracksText(parcelId);
  if (!text) {
    showToast("В посылке пока нет трек-номеров");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast("Трек-номера скопированы");
  } catch {
    showToast("Не удалось скопировать трек-номера");
  }
}

export type ParcelStatusFilter = StatusFilter;
export type { ParcelStatus };
