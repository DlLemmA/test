// ============================================
// State and validation for the batch creation form. One long form: order
// totals, pasted goods, per-line preview, added rows with their own editable
// customer, calculation and review. The customer field is a one-batch input:
// it is required for adding goods and resets with the pasted lines.
// ============================================

import { computed, onMounted, onScopeDispose, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { byn as formatBYN, cny as formatCNY } from "@/core/utils";
import { Customer } from "@/features/customers/kernel/domain";
import { reconcileBatch, type BatchItemInput, type Parcel } from "@/features/parcels/kernel/domain";
import { formatDateNumeric } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { parcelStatusInfo } from "@/features/parcels/kernel/presentation/ParcelStatusInfo";
import {
  batchTotalsDraft,
  batchUiItemDraft,
} from "@/features/parcels/kernel/presentation/detailFormDrafts";
import { parcelAddDeps } from "../ParcelAddDeps";
import { previewImport } from "../model/batchImport";

export type BatchCustomerCombo = {
  commit(): Promise<boolean>;
  focus(): void;
  text(): string;
  reset?(): void;
};

type FieldErrorKey = "expected" | "cny" | "byn" | "customer" | "csv" | "items";
type ItemErrorKey = "name" | "qty" | "price" | "customer";
type ItemErrors = Partial<Record<ItemErrorKey, string>>;
type FocusKey = string | undefined;

export type BatchSaveInput = {
  parcelId: number;
  items: BatchItemInput[];
  totals: { totalCNY: number; totalBYN: number };
};

function positiveNumber(raw: string): number {
  const value = Number(String(raw).replace(",", "."));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function useParcelAddForm() {
  const deps = parcelAddDeps();
  const route = useRoute();

  const phase = ref<"loading" | "ready" | "error">("loading");
  const drafts = ref<Parcel[]>([]);
  const customers = ref<Customer[]>([]);
  const selectedParcelId = ref(0);
  /** Never preselected: the user picks the customer for each added batch. */
  const selectedCustomerId = ref<number | null>(null);
  const expectedRaw = ref("");
  const cnyRaw = ref("");
  const bynRaw = ref("");
  const csvText = ref("");
  const items = ref<BatchItemInput[]>([]);
  const itemErrors = ref<ItemErrors[]>([]);
  const errors = reactive<Record<FieldErrorKey, string>>({
    expected: "",
    cny: "",
    byn: "",
    customer: "",
    csv: "",
    items: "",
  });

  let initialized = false;
  const loadScope = new AbortController();
  onScopeDispose(() => loadScope.abort());

  const selectedCustomer = computed(
    () => customers.value.find((customer) => customer.id === selectedCustomerId.value) ?? null,
  );
  const selectedCustomerName = computed(() => selectedCustomer.value?.name ?? "");
  const customerOptions = computed(() =>
    customers.value.map((customer) => ({ value: customer.id, label: customer.name })),
  );
  const parcelOptions = computed(() =>
    drafts.value.map((parcel) => ({
      id: parcel.id,
      label: `Посылка №${parcel.id} · ${parcelStatusInfo(parcel.status).label} · ${formatDateNumeric(parcel.createdAt)}`,
    })),
  );
  const csvPreview = computed(() => {
    if (!csvText.value.trim()) return null;
    const parsed = previewImport(csvText.value);
    const batchCustomer = selectedCustomerName.value;
    return {
      lines: parsed.lines.map((line) => ({ ...line, customerName: batchCustomer })),
      error: parsed.error,
    };
  });
  const totalCNY = computed(() => positiveNumber(cnyRaw.value));
  const totalBYN = computed(() => positiveNumber(bynRaw.value));
  const rate = computed(() => (totalCNY.value > 0 ? totalBYN.value / totalCNY.value : 0));
  const expectedCount = computed(() => {
    const value = Number(expectedRaw.value);
    return Number.isInteger(value) && value > 0 ? value : null;
  });
  const currentCNY = computed(() =>
    round2(items.value.reduce((sum, item) => sum + (Number(item.priceCNY) || 0), 0)),
  );
  const currentBYN = computed(() =>
    round2(items.value.reduce((sum, item) => sum + (Number(item.priceBYN) || 0), 0)),
  );
  const remaining = computed(() => Math.max(0, round2(totalCNY.value - currentCNY.value)));
  const progress = computed(() =>
    Math.min(100, Math.round((currentCNY.value / (totalCNY.value || 1)) * 100)),
  );
  const rateFillStyle = computed(() => ({ transform: `scaleX(${progress.value / 100})` }));
  const review = computed(
    () =>
      reconcileBatch(items.value, { totalCNY: totalCNY.value, totalBYN: totalBYN.value }).review,
  );
  const countMismatch = computed(
    () => expectedCount.value !== null && expectedCount.value !== items.value.length,
  );
  const overPaid = computed(() => review.value.kind === "overpayment");
  const hasDiff = computed(() => review.value.kind !== "balanced");
  const diffLabel = computed(() =>
    review.value.distributed
      ? "Комиссия (распределится по товарам)"
      : overPaid.value
        ? "Добавлено сверх оплаты"
        : hasDiff.value
          ? "Разница не распределена"
          : "Не учтено",
  );
  const diffValue = computed(() =>
    hasDiff.value
      ? `${formatCNY(review.value.absCNY)} · ${formatBYN(review.value.absBYN)}`
      : `${formatCNY(0)} · ${formatBYN(0)}`,
  );
  const notice = computed(() => {
    const r = review.value;
    if (r.distributed) {
      return `Похоже на комиссию сервиса оплаты: ${formatCNY(r.absCNY)} (${r.commissionPercent.toFixed(1)}% от суммы товаров) = ${formatBYN(r.absBYN)}. При сохранении она будет добавлена к ценам товаров пропорционально их стоимости — каждый заказчик заплатит свою долю, а не только вы.`;
    }
    if (overPaid.value) {
      return `Сумма товаров превышает оплату на ${formatCNY(r.absCNY)} (${formatBYN(r.absBYN)}). Проверьте цены товаров.`;
    }
    if (hasDiff.value) {
      return `Разница ${formatCNY(r.absCNY)} · ${formatBYN(r.absBYN)} не будет добавлена к ценам товаров: проверьте суммы в обеих валютах.`;
    }
    return "Вся сумма распределена по товарам. Неучтённых BYN нет.";
  });
  const reviewCustomers = computed(() => {
    const grouped = new Map<number, { id: number; name: string; count: number }>();
    for (const item of items.value) {
      const entry = grouped.get(item.customerId);
      if (entry) {
        entry.count += 1;
      } else {
        grouped.set(item.customerId, {
          id: item.customerId,
          name: customerName(item.customerId),
          count: 1,
        });
      }
    }
    return [...grouped.values()];
  });
  const reviewCustomer = computed(() => {
    if (reviewCustomers.value.length) {
      return reviewCustomers.value.map((entry) => entry.name).join(", ");
    }
    return selectedCustomerName.value || "Не выбран";
  });
  const reviewSelfPay = computed(() => {
    const ids = items.value.length
      ? new Set(items.value.map((item) => item.customerId))
      : new Set(selectedCustomerId.value === null ? [] : [selectedCustomerId.value]);
    return [...ids].some(
      (id) => customers.value.find((customer) => customer.id === id)?.autoPaid ?? false,
    );
  });

  watch(selectedCustomerId, () => {
    errors.customer = "";
  });
  watch(expectedRaw, () => {
    errors.expected = "";
  });
  watch(cnyRaw, () => {
    errors.cny = "";
  });
  watch(bynRaw, () => {
    errors.byn = "";
  });
  watch(csvText, () => {
    errors.csv = "";
  });
  watch(rate, () => {
    for (const index of items.value.keys()) syncItemPrice(index);
  });

  onMounted(() => {
    void load();
  });

  async function load(): Promise<void> {
    phase.value = "loading";
    try {
      const { drafts: foundDrafts, customers: foundCustomers } = await deps.loadOptions();
      if (loadScope.signal.aborted) return;
      drafts.value = foundDrafts;
      if (!initialized) {
        const preset = Number(route.params.parcelId);
        selectedParcelId.value =
          foundDrafts.find((parcel) => parcel.id === preset)?.id ?? foundDrafts[0]?.id ?? 0;
        initialized = true;
      } else if (
        selectedParcelId.value !== 0 &&
        !foundDrafts.some((parcel) => parcel.id === selectedParcelId.value)
      ) {
        selectedParcelId.value = foundDrafts[0]?.id ?? 0;
      }
      customers.value = foundCustomers;
      phase.value = "ready";
    } catch (error) {
      if (!loadScope.signal.aborted) phase.value = "error";
      console.error(error);
    }
  }

  function onCustomerCreated(customer: Customer): void {
    customers.value.push(customer);
  }

  function customerName(id: number): string {
    return customers.value.find((customer) => customer.id === id)?.name ?? "Заказчик не выбран";
  }

  function syncItemPrice(index: number): void {
    const item = items.value[index];
    if (!item) return;
    const price = Number(item.priceCNY);
    item.priceBYN = Number.isFinite(price) && price > 0 ? round2(price * rate.value) : 0;
  }

  function validateItemField(index: number, field: ItemErrorKey): boolean {
    const item = items.value[index];
    if (!item) return false;
    if (field === "customer") {
      const valid = customers.value.some((customer) => customer.id === item.customerId);
      itemErrors.value[index] ??= {};
      itemErrors.value[index].customer = valid ? undefined : "Укажите заказчика";
      return valid;
    }
    const draft = batchUiItemDraft(item);
    const key = field === "price" ? "priceCNY" : field === "qty" ? "quantity" : "name";
    const message = draft.ok ? undefined : draft.fieldErrors[key];
    itemErrors.value[index] ??= {};
    itemErrors.value[index][field] = message;
    if (!message) {
      if (field === "price") syncItemPrice(index);
      if (draft.ok) Object.assign(item, draft.value);
    }
    return !message;
  }

  function clearItemError(index: number, field: ItemErrorKey): void {
    if (itemErrors.value[index]) itemErrors.value[index][field] = undefined;
  }

  function removeItem(index: number): void {
    items.value.splice(index, 1);
    itemErrors.value.splice(index, 1);
  }

  async function addBatch(
    combo: BatchCustomerCombo | null,
  ): Promise<{ ok: boolean; focus?: FocusKey; added?: number }> {
    errors.customer = "";
    errors.csv = "";
    errors.items = "";
    if (!csvText.value.trim()) {
      errors.csv = "Вставьте строки для импорта";
      return { ok: false, focus: "csv" };
    }
    let customer = selectedCustomer.value;
    if (!customer) {
      const typed = combo?.text().trim() ?? "";
      if (combo && typed) {
        const committed = await combo.commit();
        if (!committed) return { ok: false, focus: "customer" };
        customer = selectedCustomer.value;
      }
    }
    if (!customer) {
      errors.customer = "Выберите заказчика — без него партию добавить нельзя";
      return { ok: false, focus: "customer" };
    }
    const preview = csvPreview.value;
    if (!preview) {
      errors.csv = "Вставьте строки для импорта";
      return { ok: false, focus: "csv" };
    }
    if (preview.error) {
      errors.csv = preview.error;
      return { ok: false, focus: "csv" };
    }
    let added = 0;
    for (const line of preview.lines) {
      if (!line.row) continue;
      items.value.push({
        ...line.row,
        priceBYN: rate.value > 0 ? round2(line.row.priceCNY * rate.value) : 0,
        customerId: customer.id,
      });
      itemErrors.value.push({});
      added += 1;
    }
    // The lines and the customer input are a one-batch form: clear both for
    // the next batch. Added rows keep their own customer.
    csvText.value = "";
    selectedCustomerId.value = null;
    combo?.reset?.();
    return { ok: true, added };
  }

  function validateForSave():
    | { ok: true; input: BatchSaveInput }
    | { ok: false; focus?: FocusKey } {
    errors.cny = "";
    errors.byn = "";
    errors.expected = "";
    errors.customer = "";
    errors.items = "";
    let focus: FocusKey;

    const totals = batchTotalsDraft({
      expected: expectedRaw.value,
      cny: cnyRaw.value,
      byn: bynRaw.value,
    });
    if (!totals.ok) {
      errors.cny = totals.fieldErrors.cny ?? "";
      errors.byn = totals.fieldErrors.byn ?? "";
      errors.expected = totals.fieldErrors.expected ?? "";
      if (errors.cny) focus = "cny";
      else if (errors.byn) focus = "byn";
      else if (errors.expected) focus = "expected";
    }

    if (items.value.length === 0) {
      errors.items = "Добавьте хотя бы один товар в партию";
      if (!focus) focus = "csv";
    }

    for (const [index, item] of items.value.entries()) {
      item.name = String(item.name ?? "").trim();
      const nextErrors: ItemErrors = {};
      if (!customers.value.some((customer) => customer.id === item.customerId)) {
        nextErrors.customer = "Укажите заказчика";
        if (!focus) focus = `item-customer-${index}`;
      }
      const draft = batchUiItemDraft(item);
      if (draft.ok) {
        Object.assign(item, draft.value);
      } else {
        nextErrors.name = draft.fieldErrors.name;
        nextErrors.qty = draft.fieldErrors.quantity;
        nextErrors.price = draft.fieldErrors.priceCNY;
        if (!focus) {
          if (draft.fieldErrors.name) focus = `item-name-${index}`;
          else if (draft.fieldErrors.quantity) focus = `item-qty-${index}`;
          else if (draft.fieldErrors.priceCNY) focus = `item-price-${index}`;
        }
      }
      itemErrors.value[index] = nextErrors;
    }

    if (focus) return { ok: false, focus };
    const validTotals = totals.ok ? totals.value : null;
    if (!validTotals) return { ok: false };
    return {
      ok: true,
      input: {
        parcelId: selectedParcelId.value,
        items: items.value.map((item) => ({ ...item })),
        totals: { totalCNY: validTotals.totalCNY, totalBYN: validTotals.totalBYN },
      },
    };
  }

  return {
    phase,
    drafts,
    customers,
    selectedParcelId,
    selectedCustomerId,
    expectedRaw,
    cnyRaw,
    bynRaw,
    csvText,
    items,
    itemErrors,
    errors,
    selectedCustomer,
    selectedCustomerName,
    customerOptions,
    parcelOptions,
    csvPreview,
    totalCNY,
    totalBYN,
    rate,
    expectedCount,
    currentCNY,
    currentBYN,
    remaining,
    progress,
    rateFillStyle,
    review,
    countMismatch,
    overPaid,
    hasDiff,
    diffLabel,
    diffValue,
    notice,
    reviewCustomers,
    reviewCustomer,
    reviewSelfPay,
    load,
    onCustomerCreated,
    customerName,
    syncItemPrice,
    validateItemField,
    clearItemError,
    removeItem,
    addBatch,
    validateForSave,
  };
}
