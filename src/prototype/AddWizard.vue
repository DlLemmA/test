<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { AlertTriangle, ChevronDown, ChevronLeft, Info, Minus, Plus, Trash2 } from "@lucide/vue";
import ConfirmSheet from "./ConfirmSheet.vue";
import { cny, money, itemsWord, type Customer } from "./data";
import {
  addWizardItem,
  closeAdd,
  customerById,
  db,
  removeWizardItem,
  round2,
  saveWizard,
  showToast,
  wizard,
} from "./store";

const scrollEl = ref<HTMLElement | null>(null);
const customerInput = ref<HTMLSelectElement | null>(null);
const cnyInput = ref<HTMLInputElement | null>(null);
const bynInput = ref<HTMLInputElement | null>(null);
const qtyInput = ref<HTMLInputElement | null>(null);
const batchInput = ref<HTMLTextAreaElement | null>(null);

const errors = reactive<Record<string, string>>({});
const batchError = ref("");
const itemsError = ref("");
const cancelOpen = ref(false);
const saving = ref(false);
let saveTimer: ReturnType<typeof setTimeout> | undefined;

const customers = computed<Customer[]>(() => db.customers);
const customer = computed(() => customerById(wizard.customerId));

const orderCNY = computed(() => Number(wizard.orderCNY.replace(",", ".")));
const orderBYN = computed(() => Number(wizard.orderBYN.replace(",", ".")));
const expectedQty = computed(() => Number(wizard.expectedQty));
const rate = computed(() =>
  Number.isFinite(orderCNY.value) && Number.isFinite(orderBYN.value) && orderCNY.value > 0
    ? orderBYN.value / orderCNY.value
    : 0,
);

const totalQty = computed(() => wizard.items.reduce((sum, item) => sum + item.quantity, 0));
const goodsCNY = computed(() =>
  round2(wizard.items.reduce((sum, item) => sum + item.priceCNY * item.quantity, 0)),
);
const goodsBYN = computed(() => round2(goodsCNY.value * rate.value));
const mismatch = computed(
  () =>
    Number.isFinite(expectedQty.value) &&
    expectedQty.value > 0 &&
    totalQty.value !== expectedQty.value,
);
const differenceBYN = computed(() =>
  round2((Number.isFinite(orderBYN.value) ? orderBYN.value : 0) - goodsBYN.value),
);

const dirty = computed(
  () =>
    wizard.items.length > 0 ||
    wizard.batchText.trim().length > 0 ||
    wizard.orderCNY.trim().length > 0 ||
    wizard.orderBYN.trim().length > 0 ||
    wizard.expectedQty.trim().length > 0,
);

const stepCaption = computed(() => {
  switch (wizard.step) {
    case 1:
      return "Шаг 1 из 3 · Данные заказа";
    case 2:
      return "Шаг 2 из 3 · Товары";
    default:
      return "Шаг 3 из 3 · Проверка";
  }
});

watch(
  () => wizard.step,
  () => {
    errors.cny = "";
    errors.byn = "";
    errors.qty = "";
    itemsError.value = "";
    void nextTick(() => scrollEl.value?.scrollTo({ top: 0 }));
  },
);

function clearError(key: string): void {
  if (errors[key]) errors[key] = "";
}

function saveDraftGuard(): void {
  if (dirty.value) cancelOpen.value = true;
  else closeAdd();
}

function discardAndClose(): void {
  cancelOpen.value = false;
  if (saveTimer) clearTimeout(saveTimer);
  saving.value = false;
  closeAdd();
}

function backStep(): void {
  if (wizard.step > 1) wizard.step = (wizard.step - 1) as 1 | 2;
}

function validateStep1(): boolean {
  let first: HTMLInputElement | HTMLSelectElement | null = null;
  if (!Number.isFinite(orderCNY.value) || orderCNY.value <= 0) {
    errors.cny = "Укажите сумму в CNY больше нуля";
    first = cnyInput.value;
  }
  if (!Number.isFinite(orderBYN.value) || orderBYN.value <= 0) {
    errors.byn = "Укажите сумму в BYN больше нуля";
    if (!first) first = bynInput.value;
  }
  const qtyText = wizard.expectedQty.trim();
  if (!/^\d+$/.test(qtyText) || Number(qtyText) <= 0) {
    errors.qty = "Укажите целое число товаров";
    if (!first) first = qtyInput.value;
  }
  if (first) {
    first.focus();
    return false;
  }
  return true;
}

function nextFromStep1(): void {
  if (validateStep1()) wizard.step = 2;
}

function parseBatch(): Array<{ name: string; priceCNY: number; quantity: number }> {
  const lines = wizard.batchText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) {
    batchError.value = "Вставьте хотя бы одну строку товара";
    return [];
  }
  const parsed: Array<{ name: string; priceCNY: number; quantity: number }> = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const parts = line.split(/[;\t]/).map((part) => part.trim());
    if (parts.length < 3) {
      batchError.value = `Строка ${i + 1}: нужен формат «Название; цена; количество»`;
      return [];
    }
    const name = parts[0] ?? "";
    const price = Number((parts[1] ?? "").replace(",", "."));
    const quantity = Number(parts[2] ?? "");
    if (!name) {
      batchError.value = `Строка ${i + 1}: укажите название товара`;
      return [];
    }
    if (!Number.isFinite(price) || price <= 0) {
      batchError.value = `Строка ${i + 1}: цена должна быть больше нуля`;
      return [];
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      batchError.value = `Строка ${i + 1}: количество должно быть целым числом`;
      return [];
    }
    parsed.push({ name, priceCNY: round2(price), quantity });
  }
  return parsed;
}

function addBatch(): void {
  batchError.value = "";
  itemsError.value = "";
  const parsed = parseBatch();
  if (!parsed.length) return;
  for (const row of parsed) addWizardItem(row.name, row.priceCNY, row.quantity);
  wizard.batchText = "";
}

function fillExample(): void {
  batchError.value = "";
  wizard.batchText = "Кроссовки New Balance 574; 150; 2\nХуди серое; 120; 1";
}

function changeQty(index: number, delta: number): void {
  const item = wizard.items[index];
  if (!item) return;
  item.quantity = Math.min(999, Math.max(1, item.quantity + delta));
}

function goReview(): void {
  if (!wizard.items.length) {
    itemsError.value = "Добавьте хотя бы один товар, чтобы перейти к проверке";
    void nextTick(() => batchInput.value?.focus());
    return;
  }
  itemsError.value = "";
  wizard.step = 3;
}

function submitWizard(): void {
  if (saving.value) return;
  saving.value = true;
  saveTimer = setTimeout(() => {
    const id = saveWizard();
    saving.value = false;
    if (id == null) {
      showToast("Не удалось сохранить партию — проверьте данные");
    }
  }, 450);
}

function requestCancel(): void {
  saveDraftGuard();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && !cancelOpen.value) {
    event.preventDefault();
    requestCancel();
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  if (saveTimer) clearTimeout(saveTimer);
});
</script>

<template>
  <div class="screen">
    <header class="nav-bar">
      <button type="button" class="nav-back nav-cancel" @click="requestCancel">
        <span>Отмена</span>
      </button>
      <span class="nav-title">Новая партия</span>
      <div class="nav-trailing" />
    </header>

    <div class="steps" aria-hidden="true">
      <div
        v-for="n in 3"
        :key="n"
        class="step-bar"
        :class="{ active: wizard.step === n, done: wizard.step > n }"
      ></div>
    </div>
    <div class="step-caption">{{ stepCaption }}</div>

    <div ref="scrollEl" class="scroll-area">
      <div class="page-gutter with-footer">
        <Transition name="step" mode="out-in">
          <!-- Step 1 -->
          <form
            v-if="wizard.step === 1"
            id="wizard-step-1"
            key="step-1"
            class="stack"
            novalidate
            @submit.prevent="nextFromStep1"
          >
            <div class="task-header">
              <h1 class="task-title">Данные заказа</h1>
              <p class="task-sub">
                Кому пришла партия и на какую сумму. Это понадобится для расчётов с заказчиком.
              </p>
            </div>

            <div class="form-stack">
              <div class="field">
                <label class="field-label" for="wizCustomer">Заказчик</label>
                <div class="select-wrap">
                  <select
                    id="wizCustomer"
                    ref="customerInput"
                    v-model.number="wizard.customerId"
                    class="select"
                  >
                    <option v-for="c in customers" :key="c.id" :value="c.id">
                      {{ c.name }}
                    </option>
                  </select>
                  <ChevronDown
                    class="select-wrap__caret"
                    :size="18"
                    :stroke-width="2"
                    aria-hidden="true"
                  />
                </div>
                <p v-if="customer?.autoPaid" class="field-hint">
                  Покупки этого заказчика не образуют долг — оплата отметится автоматически.
                </p>
              </div>

              <div class="field">
                <span class="field-label">Суммы заказа</span>
                <div class="rows-2">
                  <div class="stack gap-2">
                    <label class="field-label" for="wizCny">CNY *</label>
                    <input
                      id="wizCny"
                      ref="cnyInput"
                      v-model="wizard.orderCNY"
                      class="input"
                      :class="{ invalid: errors.cny }"
                      type="text"
                      inputmode="decimal"
                      autocomplete="off"
                      placeholder="600"
                      :aria-invalid="errors.cny ? 'true' : undefined"
                      aria-describedby="wizCnyError"
                      @input="clearError('cny')"
                    />
                    <p v-if="errors.cny" id="wizCnyError" class="field-error" role="alert">
                      {{ errors.cny }}
                    </p>
                  </div>
                  <div class="stack gap-2">
                    <label class="field-label" for="wizByn">BYN *</label>
                    <input
                      id="wizByn"
                      ref="bynInput"
                      v-model="wizard.orderBYN"
                      class="input"
                      :class="{ invalid: errors.byn }"
                      type="text"
                      inputmode="decimal"
                      autocomplete="off"
                      placeholder="78,00"
                      :aria-invalid="errors.byn ? 'true' : undefined"
                      aria-describedby="wizBynError"
                      @input="clearError('byn')"
                    />
                    <p v-if="errors.byn" id="wizBynError" class="field-error" role="alert">
                      {{ errors.byn }}
                    </p>
                  </div>
                </div>
                <p class="field-hint">
                  Обе суммы нужны для курса: BYN пересчитается в цены товаров.
                </p>
              </div>

              <div class="field">
                <label class="field-label" for="wizQty">Ожидаемое количество товаров</label>
                <input
                  id="wizQty"
                  ref="qtyInput"
                  v-model="wizard.expectedQty"
                  class="input"
                  :class="{ invalid: errors.qty }"
                  type="text"
                  inputmode="numeric"
                  autocomplete="off"
                  placeholder="Например, 3"
                  :aria-invalid="errors.qty ? 'true' : undefined"
                  aria-describedby="wizQtyHint wizQtyError"
                  @input="clearError('qty')"
                />
                <p id="wizQtyHint" class="field-hint">
                  Сверим с количеством добавленных товаров на шаге проверки.
                </p>
                <p v-if="errors.qty" id="wizQtyError" class="field-error" role="alert">
                  {{ errors.qty }}
                </p>
              </div>
            </div>
          </form>

          <!-- Step 2 -->
          <div v-else-if="wizard.step === 2" key="step-2" class="stack">
            <div class="task-header">
              <h1 class="task-title">Товары партии</h1>
              <p class="task-sub">
                Добавьте позиции списком. Цена указывается в CNY за штуку — BYN пересчитается по
                курсу заказа.
              </p>
            </div>

            <div class="group">
              <div class="pad-4 stack gap-3">
                <div class="field">
                  <label class="field-label" for="wizBatch">Строки для добавления</label>
                  <textarea
                    id="wizBatch"
                    ref="batchInput"
                    v-model="wizard.batchText"
                    class="textarea"
                    rows="3"
                    :class="{ invalid: batchError }"
                    placeholder="Название; цена CNY; количество&#10;Например: Худи серое; 120; 1"
                    :aria-invalid="batchError ? 'true' : undefined"
                    @input="batchError = ''"
                  ></textarea>
                  <p v-if="batchError" class="field-error" role="alert">{{ batchError }}</p>
                  <p v-else class="field-hint">
                    Каждая строка — один товар: название; цена за штуку в CNY; количество.
                  </p>
                </div>
                <div class="row gap-2 wrap">
                  <button type="button" class="btn btn-tonal btn-sm btn-compact" @click="addBatch">
                    <Plus :size="18" :stroke-width="2" aria-hidden="true" />
                    Добавить товары
                  </button>
                  <button type="button" class="text-btn" @click="fillExample">
                    Вставить пример
                  </button>
                </div>
              </div>
            </div>

            <div class="section-head mt-6">
              <p class="section-label">В партии · {{ itemsWord(totalQty) }}</p>
            </div>

            <p v-if="itemsError" class="field-error" role="alert">{{ itemsError }}</p>

            <div v-if="wizard.items.length" class="group">
              <div v-for="(item, index) in wizard.items" :key="item.id" class="wizard-item">
                <div class="wizard-item__name-row">
                  <div class="wizard-item__name">{{ item.name }}</div>
                  <button
                    type="button"
                    class="wizard-item__remove"
                    :aria-label="`Удалить товар: ${item.name}`"
                    @click="removeWizardItem(item.id)"
                  >
                    <Trash2 :size="18" :stroke-width="2" />
                  </button>
                </div>
                <div class="wizard-item__bottom">
                  <div class="wizard-item__meta">
                    {{ cny(item.priceCNY) }} × {{ item.quantity }} ·
                    {{ money(round2(item.priceCNY * item.quantity * rate)) }}
                  </div>
                  <div class="stepper">
                    <button
                      type="button"
                      :aria-label="`Уменьшить количество: ${item.name}`"
                      :disabled="item.quantity <= 1"
                      @click="changeQty(index, -1)"
                    >
                      <Minus :size="18" :stroke-width="2" />
                    </button>
                    <span class="stepper-value" aria-live="polite">{{ item.quantity }}</span>
                    <button
                      type="button"
                      :aria-label="`Увеличить количество: ${item.name}`"
                      @click="changeQty(index, 1)"
                    >
                      <Plus :size="18" :stroke-width="2" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div v-else class="group empty-inline">
              <p class="empty-inline__title">Пока ничего не добавлено</p>
              <p class="caption">
                Вставьте строки выше и нажмите «Добавить товары» или «Вставить пример».
              </p>
            </div>

            <div class="group mt-4">
              <div class="g-row">
                <span class="g-label">Сумма товаров</span>
                <span class="g-value">{{ cny(goodsCNY) }} · {{ money(goodsBYN) }}</span>
              </div>
              <div class="g-row">
                <span class="g-label">Ожидалось по заказу</span>
                <span class="g-value">{{ Number.isFinite(expectedQty) ? expectedQty : 0 }} шт</span>
              </div>
            </div>
          </div>

          <!-- Step 3 -->
          <div v-else key="step-3" class="stack">
            <div class="task-header">
              <h1 class="task-title">Проверка партии</h1>
              <p class="task-sub">Проверьте данные перед сохранением. Любой шаг можно исправить.</p>
            </div>

            <section class="section section-tight">
              <div class="section-head">
                <h2 class="section-label">Заказ</h2>
                <button type="button" class="text-btn" @click="wizard.step = 1">Изменить</button>
              </div>
              <div class="group">
                <div class="g-row">
                  <span class="g-label">Заказчик</span>
                  <span class="g-value">{{ customer?.name }}</span>
                </div>
                <div class="g-row">
                  <span class="g-label">Сумма заказа</span>
                  <span class="g-value">{{ cny(orderCNY) }} · {{ money(orderBYN) }}</span>
                </div>
                <div class="g-row">
                  <span class="g-label">Ожидается товаров</span>
                  <span class="g-value">{{ expectedQty }} шт</span>
                </div>
              </div>
            </section>

            <section class="section">
              <div class="section-head">
                <h2 class="section-label">Товары · {{ itemsWord(totalQty) }}</h2>
                <button type="button" class="text-btn" @click="wizard.step = 2">Изменить</button>
              </div>
              <div class="group">
                <div v-for="item in wizard.items" :key="item.id" class="item-row">
                  <div class="item-top">
                    <span class="item-name">{{ item.name }}</span>
                    <span class="item-amount">
                      {{ money(round2(item.priceCNY * item.quantity * rate)) }}
                    </span>
                  </div>
                  <div class="item-meta">
                    {{ item.quantity }} шт × {{ cny(item.priceCNY) }} =
                    {{ cny(item.priceCNY * item.quantity) }}
                  </div>
                </div>
              </div>
            </section>

            <div v-if="mismatch" class="info-box warn mt-4">
              <AlertTriangle :size="16" :stroke-width="2" aria-hidden="true" />
              <span>
                Ожидалось {{ expectedQty }} шт, добавлено {{ totalQty }}. Количество отличается —
                проверьте товары.
              </span>
            </div>

            <div v-if="customer?.autoPaid" class="info-box mt-4">
              <Info :size="16" :stroke-width="2" aria-hidden="true" />
              <span> Заказчик «{{ customer.name }}» с автооплатой: покупки не образуют долг. </span>
            </div>

            <section class="section">
              <h2 class="section-label">Итого</h2>
              <div class="group">
                <div class="g-row">
                  <span class="g-label">Товары по курсу</span>
                  <span class="g-value">{{ cny(goodsCNY) }} · {{ money(goodsBYN) }}</span>
                </div>
                <div class="g-row">
                  <span class="g-label">Сумма заказа</span>
                  <span class="g-value">{{ money(orderBYN) }}</span>
                </div>
                <div class="g-row">
                  <span class="g-label">Разница</span>
                  <span class="g-value" :class="differenceBYN === 0 ? 'ok' : 'warn'">
                    {{
                      differenceBYN === 0
                        ? "Совпадает"
                        : `${differenceBYN > 0 ? "+" : ""}${money(differenceBYN)}`
                    }}
                  </span>
                </div>
              </div>
            </section>
          </div>
        </Transition>
      </div>
    </div>

    <footer class="task-footer">
      <template v-if="wizard.step === 1">
        <button type="submit" form="wizard-step-1" class="btn btn-primary">Далее: товары</button>
      </template>
      <template v-else-if="wizard.step === 2">
        <button type="button" class="btn btn-neutral" @click="backStep">Назад</button>
        <button type="button" class="btn btn-primary" @click="goReview">Далее: проверка</button>
      </template>
      <template v-else>
        <button type="button" class="btn btn-neutral" :disabled="saving" @click="backStep">
          Назад
        </button>
        <button type="button" class="btn btn-primary" :disabled="saving" @click="submitWizard">
          {{ saving ? "Сохраняем…" : "Сохранить партию" }}
        </button>
      </template>
    </footer>

    <ConfirmSheet
      :open="cancelOpen"
      title="Закрыть мастер?"
      message="Введённые данные не сохранятся."
      confirm-label="Закрыть"
      cancel-label="Продолжить"
      destructive
      @confirm="discardAndClose"
      @cancel="cancelOpen = false"
    />
  </div>
</template>

<style scoped>
.pad-4 {
  padding: var(--sp-4);
}
.wrap {
  flex-wrap: wrap;
}
.empty-inline {
  padding: var(--sp-4);
}
.empty-inline__title {
  font-size: 15px;
  font-weight: 600;
}
.step-enter-active,
.step-leave-active {
  transition:
    opacity 160ms ease,
    transform 220ms cubic-bezier(0.32, 0.72, 0, 1);
}
.step-enter-from {
  opacity: 0;
  transform: translateX(16px);
}
.step-leave-to {
  opacity: 0;
  transform: translateX(-16px);
}
@media (prefers-reduced-motion: reduce) {
  .step-enter-active,
  .step-leave-active {
    transition: none;
  }
}
</style>
