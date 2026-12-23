<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef } from "vue";
import type { UnwrapNestedRefs } from "vue";
import { useRouter } from "vue-router";
import { useMutation, useQueryCache } from "@pinia/colada";
import ScreenNavBar from "@/app/ScreenNavBar.vue";
import { toastState } from "@/core/state";
import { byn, cny, t } from "@/core/utils";
import { messageFromError } from "@/core/validation";
import {
  ITEM_BARE_FORMS,
  UNIT_OPTIONS,
} from "@/features/parcels/kernel/presentation/ParcelPresentation";
import CustomerCombo from "@/features/customers/ui/CustomerCombo.vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import AppSelect from "@/features/shared/ui/AppSelect.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import BatchImportPreview from "./BatchImportPreview.vue";
import { useParcelAddForm, type BatchSaveInput } from "./useParcelAddForm";

type BatchForm = UnwrapNestedRefs<ReturnType<typeof useParcelAddForm>>;

const form = reactive(useParcelAddForm()) as unknown as BatchForm;
const router = useRouter();
const queryCache = useQueryCache();

const root = useTemplateRef<HTMLFormElement>("root");
const combo = useTemplateRef<InstanceType<typeof CustomerCombo>>("combo");
const csvArea = useTemplateRef<HTMLTextAreaElement>("csvArea");
const saveErrorEl = useTemplateRef<HTMLDivElement>("saveErrorEl");
const saveError = ref("");

const parcelOptions = computed(() => [
  { value: 0, label: "Новая посылка" },
  ...form.parcelOptions.map((option) => ({ value: option.id, label: option.label })),
]);

const { mutateAsync: saveParcelBatch, isLoading: saving } = useMutation({
  mutation: async (input: BatchSaveInput) => {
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

function focusKey(key: string | undefined): void {
  if (!key) return;
  void nextTick(() => {
    if (key === "customer") {
      combo.value?.focus();
      return;
    }
    if (key === "csv") {
      csvArea.value?.focus();
      return;
    }
    root.value?.querySelector<HTMLElement>(`[data-add-focus="${key}"]`)?.focus();
  });
}

async function onAddBatch(): Promise<void> {
  const result = await form.addBatch(combo.value);
  if (!result.ok) focusKey(result.focus);
}

function cancelAdd(): void {
  void router.push({ name: "parcels" });
}

async function saveBatch(): Promise<void> {
  if (saving.value) return;
  saveError.value = "";
  const validation = form.validateForSave();
  if (!validation.ok) {
    focusKey(validation.focus);
    return;
  }
  try {
    await saveParcelBatch(validation.input);
    toastState.add({
      message: `Партия сохранена (${t(ITEM_BARE_FORMS, validation.input.items.length)})`,
      type: "success",
    });
    void router.push({ name: "parcels" });
  } catch (error) {
    saveError.value = messageFromError(
      error,
      "Не удалось сохранить партию. Проверьте соединение и попробуйте ещё раз.",
    );
    void nextTick(() => saveErrorEl.value?.focus());
    console.error(error);
  }
}
</script>

<template>
  <ScreenState
    v-if="form.phase === 'loading'"
    kind="loading"
    skeleton="form"
    title="Загружаем партию…"
  />
  <ScreenState
    v-else-if="form.phase === 'error'"
    kind="error"
    message="Не удалось загрузить данные для партии. Проверьте соединение и попробуйте ещё раз."
    action-label="Повторить"
    @action="form.load()"
  />
  <form v-else ref="root" class="page page-add" novalidate @submit.prevent="saveBatch">
    <ScreenNavBar title="Новая партия" back-label="Отмена" :back-icon="false" @back="cancelAdd" />
    <header class="page-add__hero">
      <h1>Новая партия</h1>
    </header>

    <div class="page-add__groups">
      <section class="page-add__group" aria-labelledby="add-parcel-title">
        <h2 id="add-parcel-title" class="page-add__section-title">Посылка</h2>
        <div class="page-add__panel">
          <div class="page-add__row">
            <label for="addParcelSelect">Добавить в посылку</label>
            <AppSelect
              id="addParcelSelect"
              v-model="form.selectedParcelId"
              :options="parcelOptions"
              aria-label="Добавить в посылку"
            />
          </div>
        </div>
      </section>

      <section class="page-add__group" aria-labelledby="add-sums-title">
        <h2 id="add-sums-title" class="page-add__section-title">Суммы заказа</h2>
        <div class="page-add__panel">
          <div class="page-add__sums">
            <div class="page-add__field">
              <label for="sumCNY">Сумма, CNY <i aria-hidden="true">*</i></label>
              <input
                id="sumCNY"
                v-model="form.cnyRaw"
                data-add-focus="cny"
                class="font-mono tabular-nums"
                type="number"
                inputmode="decimal"
                min="0.01"
                step="0.01"
                placeholder="1000"
                :aria-invalid="form.errors.cny ? 'true' : undefined"
              />
              <p v-if="form.errors.cny" class="field-error">{{ form.errors.cny }}</p>
            </div>
            <div class="page-add__field">
              <label for="sumBYN">Сумма, BYN <i aria-hidden="true">*</i></label>
              <input
                id="sumBYN"
                v-model="form.bynRaw"
                data-add-focus="byn"
                class="font-mono tabular-nums"
                type="number"
                inputmode="decimal"
                min="0.01"
                step="0.01"
                placeholder="130"
                :aria-invalid="form.errors.byn ? 'true' : undefined"
              />
              <p v-if="form.errors.byn" class="field-error">{{ form.errors.byn }}</p>
            </div>
          </div>
          <div class="page-add__row page-add__row--after-sums">
            <label for="expectedItemsCount">Ожидаемое количество товаров</label>
            <input
              id="expectedItemsCount"
              v-model="form.expectedRaw"
              data-add-focus="expected"
              type="number"
              inputmode="numeric"
              min="1"
              step="1"
              placeholder="Например, 12"
              :aria-invalid="form.errors.expected ? 'true' : undefined"
            />
            <p v-if="form.errors.expected" class="field-error">{{ form.errors.expected }}</p>
          </div>
        </div>
      </section>

      <section class="page-add__group" aria-labelledby="add-goods-title">
        <h2 id="add-goods-title" class="page-add__section-title">Товары</h2>
        <div class="page-add__panel">
          <div class="page-add__paste">
            <label for="csvText">Строки товаров</label>
            <p class="page-add__hint">
              Название, количество, единица (шт/уп/пар), цена CNY. Например: «Носки 1 шт 22,35».
            </p>
            <textarea
              id="csvText"
              ref="csvArea"
              v-model="form.csvText"
              data-add-focus="csv"
              rows="4"
              autocomplete="off"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              placeholder="Носки 1 шт 22,35&#10;Кроссовки беговые 2 уп 45.50"
              :aria-invalid="form.errors.csv ? 'true' : undefined"
            />
            <p v-if="form.errors.csv" class="field-error">{{ form.errors.csv }}</p>
            <BatchImportPreview v-if="form.csvPreview" :preview="form.csvPreview" />
          </div>

          <div class="page-add__customer">
            <CustomerCombo
              ref="combo"
              v-model="form.selectedCustomerId"
              :customers="form.customers"
              label="Заказчик"
              required
              placeholder="Выберите заказчика"
              @customer-created="form.onCustomerCreated"
            />
            <p v-if="form.errors.customer" class="field-error" role="alert">
              {{ form.errors.customer }}
            </p>
            <p v-else class="page-add__hint">
              Заказчик для новых строк; после добавления поле очистится. У каждой строки заказчика
              можно поменять.
            </p>
            <button type="button" class="page-add__add" id="addBatchBtn" @click="onAddBatch">
              <AppIcon name="plus" /> Добавить партию
            </button>
          </div>
        </div>
      </section>

      <section class="page-add__group" aria-labelledby="add-items-title">
        <h2 id="add-items-title" class="page-add__section-title">
          В партии <span class="page-add__count">{{ form.items.length }}</span>
        </h2>
        <div class="page-add__panel">
          <p v-if="!form.items.length" class="page-add__empty">
            Товаров пока нет. Вставьте строки и добавьте партию выше.
          </p>
          <div id="batchItemsList">
            <div v-for="(item, index) in form.items" :key="index" class="page-add__item">
              <div class="page-add__item-main">
                <input
                  v-model="item.name"
                  :data-add-focus="`item-name-${index}`"
                  type="text"
                  placeholder="Название"
                  autocomplete="off"
                  aria-label="Название товара"
                  :aria-invalid="form.itemErrors[index]?.name ? 'true' : undefined"
                  @input="form.clearItemError(index, 'name')"
                  @blur="form.validateItemField(index, 'name')"
                />
                <button
                  type="button"
                  class="btn-icon btn-danger page-add__remove"
                  :aria-label="`Удалить ${item.name || 'товар'}`"
                  @click="form.removeItem(index)"
                >
                  <AppIcon name="trash" />
                </button>
              </div>
              <div class="page-add__item-grid">
                <div class="page-add__cell">
                  <label :for="`itemQty${index}`">Кол-во</label>
                  <input
                    :id="`itemQty${index}`"
                    v-model.number="item.quantity"
                    :data-add-focus="`item-qty-${index}`"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    step="1"
                    @input="form.clearItemError(index, 'qty')"
                    @blur="form.validateItemField(index, 'qty')"
                  />
                </div>
                <div class="page-add__cell">
                  <label :for="`itemUnit${index}`">Ед.</label>
                  <AppSelect
                    :id="`itemUnit${index}`"
                    v-model="item.unit"
                    :options="UNIT_OPTIONS"
                    aria-label="Единица"
                  />
                </div>
                <div class="page-add__cell">
                  <label :for="`itemPrice${index}`">Цена, CNY</label>
                  <input
                    :id="`itemPrice${index}`"
                    v-model.number="item.priceCNY"
                    :data-add-focus="`item-price-${index}`"
                    class="font-mono tabular-nums"
                    type="number"
                    inputmode="decimal"
                    min="0.01"
                    step="0.01"
                    @input="
                      form.syncItemPrice(index);
                      form.clearItemError(index, 'price');
                    "
                    @blur="form.validateItemField(index, 'price')"
                  />
                </div>
              </div>
              <p v-if="form.itemErrors[index]?.name" class="field-error">
                {{ form.itemErrors[index]?.name }}
              </p>
              <p v-if="form.itemErrors[index]?.qty" class="field-error">
                {{ form.itemErrors[index]?.qty }}
              </p>
              <p v-if="form.itemErrors[index]?.price" class="field-error">
                {{ form.itemErrors[index]?.price }}
              </p>
              <p v-if="form.itemErrors[index]?.customer" class="field-error">
                {{ form.itemErrors[index]?.customer }}
              </p>
              <div class="page-add__item-meta">
                <div class="page-add__item-customer">
                  <AppIcon name="user" />
                  <AppSelect
                    v-model="item.customerId"
                    :options="form.customerOptions"
                    :focus-key="`item-customer-${index}`"
                    :aria-label="`Заказчик для ${item.name || 'товара'}`"
                  />
                </div>
                <span class="page-add__item-total">{{ byn(item.priceBYN) }}</span>
              </div>
            </div>
          </div>
          <p v-if="form.errors.items" class="field-error" role="alert">{{ form.errors.items }}</p>
        </div>
      </section>

      <section class="page-add__group" aria-labelledby="add-calc-title">
        <h2 id="add-calc-title" class="page-add__section-title">Расчёт</h2>
        <div class="page-add__panel">
          <div class="page-add__stats">
            <div><span>Курс</span><b>1 CNY = {{ form.rate.toFixed(4) }}</b></div>
            <div><span>Цель</span><b>{{ cny(form.totalCNY) }}</b></div>
            <div><span>Добавлено</span><b>{{ cny(form.currentCNY) }}</b></div>
            <div><span>Остаток</span><b>{{ cny(form.remaining) }}</b></div>
          </div>
          <div class="page-add__track" aria-hidden="true">
            <div class="page-add__fill" :style="form.rateFillStyle" />
          </div>
          <p class="page-add__hint">{{ byn(form.currentBYN) }} из {{ byn(form.totalBYN) }}</p>
        </div>
      </section>

      <section class="page-add__group" aria-labelledby="add-review-title">
        <h2 id="add-review-title" class="page-add__section-title">Проверка</h2>
        <div class="page-add__panel">
          <div class="page-add__review">
            <template v-if="form.reviewCustomers.length">
              <div
                v-for="customer in form.reviewCustomers"
                :key="customer.id"
                class="page-add__check"
                data-customer-count
              >
                <span>{{ customer.name }}</span>
                <b>{{ t(ITEM_BARE_FORMS, customer.count) }}</b>
              </div>
            </template>
            <div v-else class="page-add__check">
              <span>Заказчик</span><b>{{ form.reviewCustomer }}</b>
            </div>
            <p v-if="form.reviewSelfPay" class="page-add__note">
              Автооплата: покупки заказчиков с автооплатой не образуют долг.
            </p>
            <div class="page-add__check">
              <span>Оплачено</span>
              <b>{{ cny(form.totalCNY) }} · {{ byn(form.totalBYN) }}</b>
            </div>
            <div class="page-add__check">
              <span>Ожидалось товаров</span><b>{{ form.expectedCount ?? "—" }}</b>
            </div>
            <div class="page-add__check">
              <span>Товаров в партии</span><b>{{ form.items.length }}</b>
            </div>
            <div class="page-add__check">
              <span>Сумма товаров</span>
              <b>{{ cny(form.review.itemCNY) }} · {{ byn(form.review.itemBYN) }}</b>
            </div>
            <div
              class="page-add__check page-add__check--total"
              :class="{ 'is-diff': form.hasDiff }"
            >
              <span>{{ form.diffLabel }}</span><b>{{ form.diffValue }}</b>
            </div>
          </div>
          <p v-if="form.countMismatch" class="page-add__notice" id="itemsCountNotice">
            Внимание: ожидалось {{ t(ITEM_BARE_FORMS, form.expectedCount!) }}, добавлено
            {{ t(ITEM_BARE_FORMS, form.items.length) }}.
          </p>
          <p class="page-add__notice" :class="{ 'is-ok': !form.hasDiff }" id="checkNotice">
            {{ form.notice }}
          </p>
        </div>
      </section>
    </div>

    <footer class="page-add__footer">
      <div v-if="saveError" ref="saveErrorEl" class="inline-error" role="alert" tabindex="-1">
        <span>{{ saveError }}</span>
        <button type="button" class="text-btn" :disabled="saving" @click="saveBatch">
          Повторить
        </button>
      </div>
      <div class="page-add__footer-row">
        <div class="page-add__summary">
          <span>{{ t(ITEM_BARE_FORMS, form.items.length) }} · {{ cny(form.totalCNY) }}</span>
          <b>Остаток {{ cny(form.remaining) }}</b>
        </div>
        <button
          type="submit"
          id="saveBatchBtn"
          class="btn-primary page-add__save"
          :disabled="saving"
          :aria-describedby="form.countMismatch ? 'itemsCountNotice checkNotice' : 'checkNotice'"
        >
          {{ saving ? "Сохраняем…" : "Сохранить" }}
        </button>
      </div>
    </footer>
  </form>
</template>

<style scoped>
.page-add {
  gap: var(--space-3);
  padding-bottom: var(--space-5);
}
.page-add__hero {
  padding: var(--space-2) var(--space-0-5) 0;
}
.page-add__hero h1 {
  margin: 0;
  color: var(--color-ink);
  font-size: var(--text-2xl);
  font-weight: 700;
  letter-spacing: var(--tracking-tighter);
  line-height: 1.15;
}
.page-add__groups {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-inline: calc(var(--space-4) * -1);
}
.page-add__group {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.page-add__panel {
  padding: var(--space-4);
  border-top: 1px solid var(--color-line-strong);
  border-bottom: 1px solid var(--color-line-strong);
  background: var(--color-paper);
}
.page-add__section-title {
  margin: 0;
  padding: 0 var(--space-4);
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: var(--tracking-wide);
  text-transform: uppercase;
}
.page-add__sums {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-3);
  padding-bottom: var(--space-2-5);
}
.page-add__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
  min-width: 0;
}
.page-add__field label {
  color: var(--color-muted);
  font-size: var(--text-sm);
  font-weight: 600;
}
.page-add__field label i {
  color: var(--color-accent-strong);
  font-style: normal;
}
.page-add__field input {
  min-height: 48px;
}
.page-add__row {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
  padding: var(--space-2-5) 0;
  border-top: 1px solid var(--color-line);
}
.page-add__row:first-of-type {
  padding-top: 0;
  border-top: 0;
}
.page-add__row--after-sums {
  padding-bottom: 0;
  border-top: 1px solid var(--color-line);
}
.page-add__row label,
.page-add__paste label {
  color: var(--color-muted);
  font-size: var(--text-sm);
  font-weight: 600;
}
.page-add__row input {
  min-height: 48px;
}
.page-add__paste {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
}
.page-add__paste textarea {
  min-height: 104px;
  resize: vertical;
}
.page-add__hint {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--text-xs);
  line-height: 1.45;
}
.page-add__customer {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-3-5);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-line-strong);
}
.page-add__customer :deep(.field) {
  margin: 0;
}
.page-add__add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1-5);
  width: 100%;
  min-height: 48px;
  border: 1px solid var(--color-accent-line);
  background: var(--color-paper);
  color: var(--color-accent-strong);
}
.page-add__add:active {
  background: var(--color-accent-soft);
}
.page-add__empty {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--text-sm);
}
.page-add__item {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) 0;
  border-top: 1px solid var(--color-line);
}
.page-add__item:first-child {
  padding-top: 0;
  border-top: 0;
}
.page-add__item:last-child {
  padding-bottom: 0;
}
.page-add__item-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 44px;
  gap: var(--space-2);
}
.page-add__item-main input {
  min-height: 44px;
}
.page-add__remove {
  inline-size: 44px;
  block-size: 44px;
  padding: 0;
}
.page-add__item-grid {
  display: grid;
  grid-template-columns: 64px 64px minmax(0, 1fr);
  gap: var(--space-2);
}
.page-add__cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.page-add__cell label {
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-weight: 600;
}
.page-add__cell input {
  min-height: 44px;
  padding-inline: var(--space-2);
}
.page-add__cell :deep(.app-select) {
  inline-size: 100%;
}
.page-add__cell :deep(.app-select__trigger) {
  min-height: 44px;
  padding: 6px 26px 6px var(--space-2);
  font-size: 16px;
}
.page-add__cell :deep(.app-select__caret) {
  inset-inline-end: 8px;
}
.page-add__item-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-top: var(--space-1-5);
  border-top: 1px dashed var(--color-line);
}
.page-add__item-customer {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
  color: var(--color-muted);
}
.page-add__item-customer .icon {
  inline-size: 13px;
  block-size: 13px;
  flex: none;
}
.page-add__item-customer :deep(.app-select) {
  inline-size: auto;
}
.page-add__item-customer :deep(.app-select__trigger) {
  inline-size: auto;
  max-inline-size: 170px;
  min-height: 44px;
  padding: 4px 28px 4px 8px;
  font-size: var(--text-sm);
  font-weight: 600;
}
.page-add__item-customer :deep(.app-select__caret) {
  inset-inline-end: 10px;
}
.page-add__item-total {
  margin: 0;
  color: var(--color-ink-soft);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.page-add__stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2-5) var(--space-4);
}
.page-add__stats > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.page-add__stats span {
  color: var(--color-muted);
  font-size: var(--text-xs);
}
.page-add__stats b {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}
.page-add__track {
  block-size: 4px;
  margin: var(--space-3) 0 var(--space-2);
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--color-line);
}
.page-add__fill {
  inline-size: 100%;
  block-size: 100%;
  border-radius: inherit;
  background: var(--color-accent);
  transform-origin: left center;
  transition: transform var(--motion-enter) var(--ease-standard);
}
.page-add__review {
  display: flex;
  flex-direction: column;
}
.page-add__check {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: 44px;
  padding: var(--space-2) 0;
  border-top: 1px solid var(--color-line);
  font-size: var(--text-sm);
}
.page-add__check:first-child {
  border-top: 0;
  padding-top: 0;
}
.page-add__check span {
  color: var(--color-muted);
}
.page-add__check b {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.page-add__check--total {
  border-top-color: var(--color-line-strong);
  font-weight: 600;
}
.page-add__check--total.is-diff b {
  color: var(--color-warning);
}
.page-add__note {
  margin: 0 0 var(--space-2);
  padding: var(--space-2-5) var(--space-3);
  border-left: 3px solid var(--color-accent);
  border-radius: var(--radius-xs);
  background: var(--color-accent-wash);
  color: var(--color-ink-soft);
  font-size: var(--text-xs);
  line-height: 1.45;
}
.page-add__notice {
  margin: var(--space-2-5) 0 0;
  padding-left: var(--space-2-5);
  border-left: 3px solid var(--color-warning);
  color: var(--color-ink-soft);
  font-size: var(--text-xs);
  line-height: 1.45;
}
.page-add__notice.is-ok {
  border-left-color: var(--color-positive);
}
.page-add__footer {
  position: fixed;
  z-index: var(--z-nav);
  left: 50%;
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  inline-size: 100%;
  max-inline-size: 42rem;
  padding: var(--space-2-5) var(--space-4) calc(var(--space-2-5) + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--color-line-strong);
  background: var(--color-paper);
  box-shadow: 0 -8px 24px color-mix(in oklab, var(--color-ink) 10%, transparent);
  transform: translateX(-50%);
}
.page-add__footer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.page-add__summary {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.page-add__summary span {
  overflow: hidden;
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.page-add__summary b {
  overflow: hidden;
  color: var(--color-ink);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.page-add__save {
  flex: none;
  min-width: 128px;
  min-height: 44px;
  padding-inline: var(--space-4);
}
@media (prefers-reduced-motion: reduce) {
  .page-add__fill {
    transition: none;
  }
}
</style>
