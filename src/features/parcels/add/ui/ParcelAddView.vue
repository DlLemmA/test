<script setup lang="ts">
import { computed, nextTick, onMounted, onScopeDispose, ref, useTemplateRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useMutation, useQueryCache } from "@pinia/colada";
import { parcelKeys } from "@/core/queryKeys";
import type { Customer } from "@/features/customers/kernel/domain";
import { customerLabel } from "@/features/customers/kernel/presentation/CustomerPresentation";
import { toastState } from "@/core/state";
import { cny, byn, t } from "@/core/utils";
import { reconcileBatch, type BatchItemInput, type Parcel } from "@/features/parcels/kernel/domain";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import WizardSteps from "@/features/shared/ui/WizardSteps.vue";
import type { WizardStep } from "@/features/shared/ui/wizardSteps";
import CustomerCombo from "@/features/customers/ui/CustomerCombo.vue";
import { previewImport, type ItemRow } from "../model/batchImport";
import {
  formatDateNumeric,
  ITEM_BARE_FORMS,
  UNIT_OPTIONS,
} from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { parcelStatusInfo } from "@/features/parcels/kernel/presentation/ParcelStatusInfo";
import { batchTotalsDraft } from "@/features/parcels/kernel/presentation/detailFormDrafts";
import { parcelAddDeps } from "../ParcelAddDeps";

const deps = parcelAddDeps();
const route = useRoute();
const router = useRouter();
const queryCache = useQueryCache();

const { mutateAsync: saveParcelBatch, isLoading: saving } = useMutation({
  mutation: async (input: {
    parcelId: number;
    items: BatchItemInput[];
    totals: { totalCNY: number; totalBYN: number };
  }) => {
    const services = await import("@/features/shared/services");
    if (input.parcelId === 0) {
      return services.createParcelBatch(input.items, input.totals);
    }
    return services.addItemsToParcel(input.parcelId, input.items, input.totals);
  },
  onSuccess: async () => {
    await queryCache.invalidateQueries({ key: ["parcels"] });
  },
});

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const STEP_LABELS = ["Данные заказа", "Товары", "Проверка"] as const;
const STEP_IDS = ["sums", "items", "review"] as const;

const step = ref(1);
const phase = ref<"loading" | "ready" | "error">("loading");
const drafts = ref<Parcel[]>([]);
/** 0 — create a new parcel; otherwise append the batch to this draft.
 * Defaults to the newest draft; new parcel is an explicit option. */
const selectedParcelId = ref(0);
const customers = ref<Customer[]>([]);
const expectedRaw = ref("");
const cnyRaw = ref("");
const bynRaw = ref("");
const expectedCount = ref<number | null>(null);
const totalCNY = ref(0);
const totalBYN = ref(0);
const items = ref<BatchItemInput[]>([]);
const selectedCustomerId = ref<number | null>(null);
const csvText = ref("");
const csvPreview = computed(() => (csvText.value.trim() ? previewImport(csvText.value) : null));
const formError = ref("");
const saveError = ref("");
const saveErrorEl = useTemplateRef<HTMLDivElement>("saveErrorEl");

const root = useTemplateRef<HTMLElement>("root");
const stage1Form = useTemplateRef<HTMLFormElement>("stage1Form");
const cnyInput = useTemplateRef<HTMLInputElement>("cnyInput");
const bynInput = useTemplateRef<HTMLInputElement>("bynInput");
const expectedInput = useTemplateRef<HTMLInputElement>("expectedInput");
const csvTextArea = useTemplateRef<HTMLTextAreaElement>("csvTextArea");
const combo = useTemplateRef<InstanceType<typeof CustomerCombo>>("combo");

let initialized = false;

const rate = computed(() => (totalCNY.value > 0 ? totalBYN.value / totalCNY.value : 0));
const currentCNY = computed(() => items.value.reduce((sum, item) => sum + item.priceCNY, 0));
const currentBYN = computed(() => items.value.reduce((sum, item) => sum + item.priceBYN, 0));
const remaining = computed(() => Math.max(0, totalCNY.value - currentCNY.value));
const progress = computed(() =>
  Math.min(100, Math.round((currentCNY.value / (totalCNY.value || 1)) * 100)),
);
const rateFillStyle = computed(() => ({ transform: `scaleX(${progress.value / 100})` }));
const steps = computed<WizardStep[]>(() =>
  STEP_LABELS.map((label, index) => {
    const number = index + 1;
    return {
      id: STEP_IDS[index]!,
      label,
      disabled: number > step.value,
      title: number > step.value ? "Сначала заполните предыдущий шаг" : undefined,
      backValue: number < step.value ? number : undefined,
    };
  }),
);

const review = computed(
  () => reconcileBatch(items.value, { totalCNY: totalCNY.value, totalBYN: totalBYN.value }).review,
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
    ? `${cny(review.value.absCNY)} · ${byn(review.value.absBYN)}`
    : `${cny(0)} · ${byn(0)}`,
);
const notice = computed(() => {
  const r = review.value;
  if (r.distributed) {
    return `Похоже на комиссию сервиса оплаты: ${cny(r.absCNY)} (${r.commissionPercent.toFixed(1)}% от суммы товаров) = ${byn(r.absBYN)}. При сохранении она будет добавлена к ценам товаров пропорционально их стоимости — каждый заказчик заплатит свою долю, а не только вы.`;
  }
  if (overPaid.value) {
    return `Сумма товаров превышает оплату на ${cny(r.absCNY)} (${byn(r.absBYN)}). Проверьте цены товаров.`;
  }
  if (hasDiff.value) {
    return `Разница ${cny(r.absCNY)} · ${byn(r.absBYN)} не будет добавлена к ценам товаров: проверьте суммы в обеих валютах.`;
  }
  return "Вся сумма распределена по товарам. Неучтённых BYN нет.";
});
const reviewCustomer = computed(() => {
  const fromItem = items.value[0]?.customerId ?? selectedCustomerId.value;
  const customer = customers.value.find((c) => c.id === fromItem);
  return customerLabel({
    name: customer?.name ?? "Без заказчика",
    autoPaid: customer?.autoPaid ?? false,
  });
});
const reviewSelfPay = computed(() => {
  const fromItem = items.value[0]?.customerId ?? selectedCustomerId.value;
  return customers.value.find((c) => c.id === fromItem)?.autoPaid ?? false;
});

const loadScope = new AbortController();
onScopeDispose(() => loadScope.abort());

async function load(): Promise<void> {
  phase.value = "loading";
  try {
    const { drafts: foundDrafts, customers: foundCustomers } = await deps.loadOptions();
    if (loadScope.signal.aborted) return;

    drafts.value = foundDrafts;
    const latestDraftId = drafts.value[0]?.id ?? 0;
    if (!initialized) {
      const preset = Number(route.params.parcelId);
      selectedParcelId.value =
        drafts.value.find((parcel) => parcel.id === preset)?.id ?? latestDraftId;
      selectedCustomerId.value = foundCustomers[0]?.id ?? null;
      initialized = true;
    } else if (
      selectedParcelId.value !== 0 &&
      !drafts.value.some((parcel) => parcel.id === selectedParcelId.value)
    ) {
      selectedParcelId.value = latestDraftId;
    }
    customers.value = foundCustomers;
    phase.value = "ready";
  } catch (error) {
    if (!loadScope.signal.aborted) phase.value = "error";
    console.error(error);
  }
}
onMounted(load);

function refresh(): void {
  void load();
}

function focusNext(selector: string): void {
  void nextTick(() => root.value?.querySelector<HTMLElement>(selector)?.focus());
}

function navigateStep(id: string): void {
  const next = STEP_IDS.indexOf(id as (typeof STEP_IDS)[number]) + 1;
  if (next <= 0 || next >= step.value) return;
  step.value = next;
  focusNext("[data-autofocus]");
}

function setFieldError(field: Field | null, invalid: boolean, message: string): boolean {
  if (!field) return !invalid;
  field.setCustomValidity(invalid ? message : "");
  field.setAttribute("aria-invalid", String(invalid));
  return !invalid;
}

function clearFieldError(event: Event): void {
  const field = event.target as Field | null;
  if (!field || typeof field.setCustomValidity !== "function") return;
  field.setCustomValidity("");
  field.removeAttribute("aria-invalid");
  formError.value = "";
  saveError.value = "";
}

async function submitStep1(): Promise<void> {
  const draft = batchTotalsDraft({
    expected: expectedRaw.value,
    cny: cnyRaw.value,
    byn: bynRaw.value,
  });
  const cnyValid = setFieldError(
    cnyInput.value,
    draft.ok ? false : draft.fields.includes("cny"),
    "Укажите сумму заказа в CNY",
  );
  const bynValid = setFieldError(
    bynInput.value,
    draft.ok ? false : draft.fields.includes("byn"),
    "Укажите сумму заказа в BYN",
  );
  const expectedValid = setFieldError(
    expectedInput.value,
    draft.ok ? false : draft.fields.includes("expected"),
    "Укажите количество товаров целым числом от 1",
  );
  if (!draft.ok || !cnyValid || !bynValid || !expectedValid) {
    formError.value = draft.ok ? "Проверьте выделенные поля" : draft.message;
    (!cnyValid ? cnyInput.value : !bynValid ? bynInput.value : expectedInput.value)?.focus();
    return;
  }

  let selected = syncCustomer();
  if (!selected) {
    if (!(await combo.value?.commit())) {
      formError.value = "Укажите заказчика для партии";
      combo.value?.focus();
      return;
    }
    selected = syncCustomer();
  }
  if (!selected) {
    formError.value = "Укажите заказчика для партии";
    combo.value?.focus();
    return;
  }

  formError.value = "";
  expectedCount.value = draft.value.expectedCount;
  totalCNY.value = draft.value.totalCNY;
  totalBYN.value = draft.value.totalBYN;
  step.value = 2;
  focusNext("[data-autofocus]");
}

function syncCustomer(): Customer | null {
  const snapshot = combo.value?.snapshot();
  if (snapshot) {
    customers.value = snapshot.customers;
    selectedCustomerId.value = snapshot.selectedCustomerId;
  }
  return combo.value?.selectedCustomer() ?? null;
}

function currentCustomer(): Customer | null {
  const fromCombo = syncCustomer();
  if (fromCombo) return fromCombo;
  return customers.value.find((customer) => customer.id === selectedCustomerId.value) ?? null;
}

async function checkCustomer(): Promise<boolean> {
  const selected = currentCustomer();
  if (selected) return true;
  if (!(await combo.value?.commit())) {
    formError.value = "Укажите заказчика для партии";
    combo.value?.focus();
    return false;
  }
  return currentCustomer() !== null;
}

function appendRows(rows: ItemRow[]): void {
  const customerId = currentCustomer()?.id ?? selectedCustomerId.value ?? 0;
  for (const row of rows) {
    items.value.push({
      ...row,
      priceBYN: Math.round(row.priceCNY * rate.value * 100) / 100,
      customerId,
    });
  }
}

async function addPlainBatch(): Promise<void> {
  // iOS only opens the keyboard inside the tap gesture, before any await.
  csvTextArea.value?.focus();
  if (!(await checkCustomer())) return;
  if (!csvText.value.trim()) {
    formError.value = "Вставьте строки для импорта";
    csvTextArea.value?.focus();
    return;
  }
  const preview = previewImport(csvText.value);
  if (preview.error) {
    setFieldError(csvTextArea.value, true, preview.error);
    formError.value = preview.error;
    csvTextArea.value?.focus();
    return;
  }
  appendRows(preview.rows);
  csvText.value = "";
  toastState.add({ message: `Добавлено в партию: ${preview.rows.length}`, type: "success" });
  focusNext("[data-autofocus]");
}

function removeItem(index: number): void {
  items.value.splice(index, 1);
}

function itemField(index: number, field: "name" | "price" | "qty"): Field | null {
  return root.value?.querySelector<Field>(`[data-item-${field}="${index}"]`) ?? null;
}

function syncItemPrice(index: number): void {
  const item = items.value[index];
  if (!item) return;
  item.priceBYN = Math.round(Number(item.priceCNY) * rate.value * 100) / 100;
}

function validateItemField(index: number, field: "name" | "price" | "qty"): boolean {
  const item = items.value[index];
  const input = itemField(index, field);
  if (!item) return false;
  if (field === "name") {
    return setFieldError(input, !item.name.trim(), "Укажите название товара");
  }
  if (field === "qty") {
    const quantity = Number(item.quantity);
    return setFieldError(
      input,
      !Number.isInteger(quantity) || quantity < 1,
      "Укажите количество от 1",
    );
  }
  const price = Number(item.priceCNY);
  const valid = setFieldError(input, !Number.isFinite(price) || price <= 0, "Укажите цену в CNY");
  if (valid) syncItemPrice(index);
  return valid;
}

function goToReview(): void {
  if (items.value.length === 0) {
    formError.value = "Добавьте хотя бы один товар в партию";
    focusNext("#csvText");
    return;
  }
  for (const [index, item] of items.value.entries()) {
    item.name = item.name.trim();
    if (!validateItemField(index, "name")) {
      formError.value = "Проверьте выделенные поля";
      itemField(index, "name")?.focus();
      return;
    }
    if (!validateItemField(index, "qty")) {
      formError.value = "Проверьте выделенные поля";
      itemField(index, "qty")?.focus();
      return;
    }
    if (!validateItemField(index, "price")) {
      formError.value = "Проверьте выделенные поля";
      itemField(index, "price")?.focus();
      return;
    }
  }
  formError.value = "";
  step.value = 3;
  focusNext("[data-autofocus]");
}

async function saveBatch(): Promise<void> {
  if (saving.value) return;
  saveError.value = "";
  try {
    await saveParcelBatch({
      parcelId: selectedParcelId.value,
      items: items.value,
      totals: { totalCNY: totalCNY.value, totalBYN: totalBYN.value },
    });
    toastState.add({
      message: `Партия сохранена (${t(ITEM_BARE_FORMS, items.value.length)})`,
      type: "success",
    });
    void router.push({ name: "parcels" });
  } catch (error) {
    saveError.value = "Не удалось сохранить партию. Проверьте соединение и попробуйте ещё раз.";
    void nextTick(() => saveErrorEl.value?.focus());
    console.error(error);
  }
}
</script>

<template>
  <div ref="root" class="page page-batch">
    <ScreenState
      v-if="phase === 'loading'"
      kind="loading"
      skeleton="form"
      title="Загружаем партию…"
    />
    <ScreenState
      v-else-if="phase === 'error'"
      kind="error"
      message="Не удалось загрузить данные для партии. Проверьте соединение и попробуйте ещё раз."
      action-label="Повторить"
      @action="refresh"
    />
    <template v-else>
      <header class="page-head">
        <h1>
          {{ step === 1 ? "Новая партия" : step === 2 ? "Товары партии" : "Проверка партии" }}
        </h1>
      </header>

      <WizardSteps
        :steps="steps"
        :current="STEP_IDS[step - 1]!"
        label="Этапы"
        @navigate="navigateStep"
      />

      <form
        v-if="step === 1"
        id="stage1Form"
        ref="stage1Form"
        novalidate
        aria-label="Данные заказа"
        @submit.prevent="submitStep1"
        @input="clearFieldError"
        @change="clearFieldError"
      >
        <p v-if="formError" class="field-error" role="alert">{{ formError }}</p>
        <CustomerCombo
          ref="combo"
          :customers="customers"
          :selected-customer-id="selectedCustomerId"
        />
        <div class="field">
          <label for="addParcelSelect">Добавить в посылку</label>
          <div class="picker">
            <select
              id="addParcelSelect"
              v-model.number="selectedParcelId"
              class="picker__control"
              name="parcelId"
            >
              <option :value="0">Новая посылка</option>
              <option v-for="parcel in drafts" :key="parcel.id" :value="parcel.id">
                Посылка №{{ parcel.id }} · {{ parcelStatusInfo(parcel.status).label }} ·
                {{ formatDateNumeric(parcel.createdAt) }}
              </option>
            </select>
            <span class="picker__caret" aria-hidden="true" />
          </div>
        </div>
        <div class="field">
          <label for="sumCNY">Сумма заказа, CNY *</label>
          <input
            id="sumCNY"
            ref="cnyInput"
            v-model="cnyRaw"
            name="totalCNY"
            type="number"
            inputmode="decimal"
            min="0.01"
            step="0.01"
            required
            data-autofocus
            enterkeyhint="next"
            placeholder="Например, 1000"
          />
        </div>
        <div class="field">
          <label for="sumBYN">Сумма заказа, BYN *</label>
          <input
            id="sumBYN"
            ref="bynInput"
            v-model="bynRaw"
            name="totalBYN"
            type="number"
            inputmode="decimal"
            min="0.01"
            step="0.01"
            required
            enterkeyhint="next"
            placeholder="Например, 130"
          />
        </div>
        <div class="field">
          <label for="expectedItemsCount">Ожидаемое количество товаров</label>
          <span id="expectedItemsHint" class="small muted block mb-1">
            Сверим с количеством добавленных товаров на шаге проверки
          </span>
          <input
            id="expectedItemsCount"
            ref="expectedInput"
            v-model="expectedRaw"
            name="expectedItemsCount"
            type="number"
            inputmode="numeric"
            min="1"
            step="1"
            aria-describedby="expectedItemsHint"
            enterkeyhint="done"
            placeholder="Например, 12"
          />
        </div>
        <div class="form-actions">
          <button type="submit" class="btn-primary w-full">
            <AppIcon name="arrowRight" /> Далее: товары
          </button>
        </div>
      </form>

      <template v-else-if="step === 2">
        <p v-if="formError" class="field-error" role="alert">{{ formError }}</p>

        <div class="batch-add">
          <div class="batch-add__group">
            <p class="batch-add__label">Добавить строки</p>
            <p class="small muted">
              Формат строки: название, количество, единица (шт/уп/пар), цена CNY. Например: «Носки 1
              шт 22,35».
            </p>
            <label for="csvText">Строки товаров</label>
            <textarea
              id="csvText"
              ref="csvTextArea"
              v-model="csvText"
              rows="5"
              data-autofocus
              autocomplete="off"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="enter"
              placeholder="Носки 1 шт 22,35&#10;Кроссовки беговые 2 уп 45.50"
            />
            <div v-if="csvPreview" class="import-preview" aria-live="polite">
              <p class="import-preview__title">Проверка строк</p>
              <ol class="import-preview__lines">
                <li
                  v-for="line in csvPreview.lines"
                  :key="line.number"
                  class="import-preview__line"
                  :class="{ 'is-error': Boolean(line.error) }"
                  :data-line="line.number"
                >
                  <span class="import-preview__num">{{ line.number }}</span>
                  <span class="import-preview__raw">{{ line.raw }}</span>
                  <span v-if="line.error" class="import-preview__error">
                    Строка {{ line.number }}: {{ line.error }}
                  </span>
                  <span v-else-if="line.row" class="import-preview__ok">
                    {{ line.row.name }} · {{ line.row.quantity }} × {{ cny(line.row.priceCNY) }}
                  </span>
                </li>
              </ol>
            </div>
          </div>
          <div class="form-actions">
            <button
              type="button"
              class="btn-secondary w-full"
              id="addBatchBtn"
              @click="addPlainBatch"
            >
              <AppIcon name="plus" /> Добавить партию
            </button>
          </div>
        </div>

        <div id="batchItemsList" class="batch-items">
          <div v-for="(item, index) in items" :key="index" class="item batch-edit-row">
            <div class="batch-edit-row__main">
              <label :for="`itemName${index}`" class="sr-only">Название товара</label>
              <input
                :id="`itemName${index}`"
                v-model="item.name"
                :data-item-name="index"
                class="batch-edit-row__name"
                type="text"
                required
                autocomplete="off"
                autocapitalize="sentences"
                spellcheck="false"
                enterkeyhint="next"
                placeholder="Название"
                @input="clearFieldError"
                @blur="validateItemField(index, 'name')"
              />
              <label :for="`itemQty${index}`" class="sr-only">Количество</label>
              <input
                :id="`itemQty${index}`"
                v-model.number="item.quantity"
                :data-item-qty="index"
                class="batch-edit-row__qty"
                type="number"
                inputmode="numeric"
                min="1"
                step="1"
                required
                enterkeyhint="next"
                aria-label="Количество"
                @input="clearFieldError"
                @blur="validateItemField(index, 'qty')"
              />
              <label :for="`itemUnit${index}`" class="sr-only">Единица</label>
              <div class="picker batch-edit-row__unit">
                <select
                  :id="`itemUnit${index}`"
                  v-model="item.unit"
                  class="picker__control"
                  enterkeyhint="next"
                >
                  <option v-for="option in UNIT_OPTIONS" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </option>
                </select>
                <span class="picker__caret" aria-hidden="true" />
              </div>
              <button
                type="button"
                class="btn-icon btn-danger"
                :data-remove="index"
                :aria-label="`Удалить ${item.name}`"
                @click="removeItem(index)"
              >
                <AppIcon name="trash" />
              </button>
            </div>
            <div class="batch-edit-row__price">
              <label :for="`itemPrice${index}`" class="sr-only">Цена в CNY</label>
              <div class="batch-edit-row__price-field">
                <input
                  :id="`itemPrice${index}`"
                  v-model.number="item.priceCNY"
                  :data-item-price="index"
                  class="batch-edit-row__price-input"
                  type="number"
                  inputmode="decimal"
                  min="0.01"
                  step="0.01"
                  required
                  enterkeyhint="done"
                  placeholder="50"
                  @input="clearFieldError"
                  @blur="validateItemField(index, 'price')"
                  @change="syncItemPrice(index)"
                />
                <span class="batch-edit-row__currency">CNY</span>
              </div>
              <span class="batch-edit-row__total">{{ byn(item.priceBYN) }}</span>
            </div>
          </div>
          <div v-if="!items.length" class="empty">Товаров пока нет. Добавьте первый выше.</div>
        </div>

        <div class="rate-strip" aria-label="Расчёт партии">
          <div><span>Курс</span><b>1 CNY = {{ rate.toFixed(4) }}</b></div>
          <div><span>Цель</span><b>{{ cny(totalCNY) }}</b></div>
          <div><span>Добавлено</span><b>{{ cny(currentCNY) }}</b></div>
          <div><span>Остаток</span><b>{{ cny(remaining) }}</b></div>
          <div class="rate-track" aria-hidden="true">
            <div class="rate-fill" :style="rateFillStyle" />
          </div>
        </div>
        <p class="small muted">{{ byn(currentBYN) }} из {{ byn(totalBYN) }}</p>

        <div class="form-actions form-actions--final">
          <button type="button" class="btn-primary w-full" id="checkStepBtn" @click="goToReview">
            <AppIcon name="arrowRight" /> Далее: проверка
          </button>
        </div>
      </template>

      <template v-else>
        <h1 id="checkTitle" tabindex="-1" data-autofocus class="sr-only">Проверка партии</h1>
        <div class="check-list">
          <div class="check-row"><span>Заказчик</span><b>{{ reviewCustomer }}</b></div>
          <p v-if="reviewSelfPay" class="info-box">
            Автооплата: долг по покупкам этого заказчика не считается.
          </p>
          <div class="check-row">
            <span>Оплачено</span><b>{{ cny(totalCNY) }} · {{ byn(totalBYN) }}</b>
          </div>
          <div class="check-row"><span>Курс</span><b>1 CNY = {{ rate.toFixed(4) }}</b></div>
          <div class="check-row">
            <span>Ожидалось товаров</span><b>{{ expectedCount ?? "—" }}</b>
          </div>
          <div class="check-row"><span>Товаров в партии</span><b>{{ items.length }}</b></div>
          <div class="check-row">
            <span>Сумма товаров</span><b>{{ cny(review.itemCNY) }} · {{ byn(review.itemBYN) }}</b>
          </div>
          <div class="check-row check-row--total">
            <span>{{ diffLabel }}</span><b>{{ diffValue }}</b>
          </div>
        </div>

        <p v-if="countMismatch" class="check-notice" id="itemsCountNotice">
          Внимание: ожидалось {{ t(ITEM_BARE_FORMS, expectedCount!) }}, добавлено
          {{ t(ITEM_BARE_FORMS, items.length) }}. Проверьте список товаров перед сохранением.
        </p>
        <p class="check-notice" :class="{ 'is-ok': !hasDiff }" id="checkNotice">{{ notice }}</p>

        <div v-if="saveError" ref="saveErrorEl" class="inline-error" role="alert" tabindex="-1">
          <span>{{ saveError }}</span>
          <button type="button" class="text-btn" @click="saveBatch">Повторить</button>
        </div>
        <div class="form-actions form-actions--final">
          <button
            type="button"
            class="btn-primary w-full"
            id="saveBatchBtn"
            :disabled="saving"
            :aria-describedby="countMismatch ? 'checkNotice itemsCountNotice' : 'checkNotice'"
            @click="saveBatch"
          >
            <AppIcon name="check" />
            {{
              saving
                ? "Сохраняем…"
                : countMismatch
                  ? "Проверьте количество товаров"
                  : `Сохранить партию (${items.length})`
            }}
          </button>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
/* Batch wizard — a ledger worksheet, not a card stack */
.page-batch form .field + .field {
  margin-top: var(--space-3);
}
.batch-add {
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-line);
}
.batch-items {
  margin-top: var(--space-4);
  border-top: 1px solid var(--color-line);
}
.batch-edit-row {
  padding: var(--space-2-5) var(--space-0-5);
  border-top: 1px solid var(--color-line);
}
.batch-edit-row:first-child {
  border-top: 0;
}
.batch-edit-row__main,
.batch-edit-row__price {
  display: grid;
  align-items: center;
  gap: var(--space-2);
}
.batch-edit-row__main {
  grid-template-columns: minmax(0, 1fr) 64px 64px auto;
}
.batch-edit-row__price {
  grid-template-columns: minmax(0, 1fr) auto;
  margin-top: var(--space-2);
}
.batch-edit-row__name,
.batch-edit-row__qty,
.batch-edit-row__price-input,
.batch-edit-row__unit .picker__control {
  padding-inline: var(--space-2);
}
.batch-edit-row__qty,
.batch-edit-row__unit .picker__control {
  padding-inline-end: var(--space-4);
  font-variant-numeric: tabular-nums;
}
.batch-edit-row__price-field {
  position: relative;
}
.batch-edit-row__price-input {
  padding-inline-end: var(--space-8);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}
.batch-edit-row__currency {
  position: absolute;
  inset-inline-end: var(--space-2);
  top: 50%;
  transform: translateY(-50%);
  color: var(--color-muted);
  font-size: 12px;
  font-weight: 650;
  pointer-events: none;
}
.batch-edit-row__total {
  font-family: var(--font-mono);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.batch-add__label {
  margin: 0 0 var(--space-1);
  color: var(--color-ink);
  font-size: 14px;
  font-weight: 650;
}
.import-preview {
  margin-top: var(--space-2-5);
  padding: var(--space-2) var(--space-2-5);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
  background: var(--color-paper);
}
.import-preview__title {
  margin: 0 0 var(--space-1);
  color: var(--color-muted);
  font-size: 12px;
  font-weight: 650;
}
.import-preview__lines {
  list-style: none;
  margin: 0;
  padding: 0;
}
.import-preview__line {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr);
  gap: 0 var(--space-2);
  padding: var(--space-1-5) 0;
  border-top: 1px solid var(--color-line);
  font-size: 12px;
}
.import-preview__line:first-child {
  border-top: 0;
}
.import-preview__num {
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}
.import-preview__raw {
  overflow-wrap: anywhere;
}
.import-preview__ok,
.import-preview__error {
  grid-column: 2;
  font-size: var(--text-xs);
}
.import-preview__ok {
  color: var(--color-positive);
}
.import-preview__error {
  color: var(--color-negative);
}
.batch-add textarea {
  min-height: 96px;
  font-size: 16px;
  resize: vertical;
}
.batch-add textarea[aria-invalid="true"] {
  border-color: var(--color-negative);
  background: var(--color-negative-wash);
}
.page-batch :is(input, select) {
  min-height: 48px;
  font-size: 16px;
}
.page-batch :is(input, select)[aria-invalid="true"] {
  border-color: var(--color-negative);
  background: var(--color-negative-wash);
}
/* Keep the coarse-pointer override after the base rule so it still wins. */
@media (pointer: coarse) {
  .page-batch :is(input, select) {
    min-height: 52px;
  }
}
.info-box {
  margin: var(--space-2) 0 0;
  padding: var(--space-2-5) var(--space-3);
  border-left: 3px solid var(--color-accent);
  border-radius: var(--radius-xs);
  background: var(--color-accent-wash);
  color: var(--color-ink-soft);
  font-size: 13px;
  line-height: 1.45;
}
.check-notice {
  margin: var(--space-3) 0 0;
  padding: var(--space-2-5) var(--space-3);
  border-left: 3px solid var(--color-warning);
  border-radius: var(--radius-xs);
  background: var(--color-paper);
  color: var(--color-ink-soft);
  font-size: 13px;
  line-height: 1.45;
}
.check-notice.is-ok {
  border-left-color: var(--color-positive);
}
.rate-strip {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2) var(--space-4);
  margin-top: var(--space-4);
  padding: 11px 0;
  border-top: 1px solid var(--color-line);
  border-bottom: 1px solid var(--color-line);
}
.rate-strip > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}
.rate-strip span {
  color: var(--color-muted);
  font-size: 12px;
}
.rate-strip b {
  font-family: var(--font-mono);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.rate-track {
  grid-column: 1 / -1;
  height: 3px;
  margin-top: 3px;
  overflow: hidden;
  border-radius: var(--radius-2xs);
  background: var(--color-line);
}
.rate-fill {
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--color-accent);
  transform-origin: left center;
}
@media (prefers-reduced-motion: no-preference) {
  .rate-fill {
    transition: transform 180ms ease-out;
  }
}
.btn-secondary.w-full,
.btn-primary.w-full {
  min-height: 48px;
}
</style>
