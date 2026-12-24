<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";
import { AlertTriangle, ChevronDown, Info, Minus, Plus, Trash2, X } from "@lucide/vue";
import ConfirmSheet from "./ConfirmSheet.vue";
import { cny, money } from "./data";
import { closeAdd } from "./store";
import { useWizardForm } from "./useWizardForm";

const {
  wizard,
  errors,
  batchError,
  itemsError,
  saving,
  customers,
  customer,
  orderCNY,
  orderBYN,
  expectedQty,
  totalQty,
  goodsCNY,
  goodsBYN,
  mismatch,
  differenceBYN,
  dirty,
  clearError,
  validateStep1,
  validateGoods,
  addBatch,
  fillExample,
  changeQty,
  removeItem,
  submit,
  dispose,
  livePriceBYN,
} = useWizardForm();

const titleId = useId();
const cancelOpen = ref(false);
const bodyEl = ref<HTMLElement | null>(null);

const STEPS = [
  { step: 1 as const, label: "Заказ" },
  { step: 2 as const, label: "Товары" },
  { step: 3 as const, label: "Проверка" },
];

const primaryLabel = computed(() => {
  if (wizard.step === 1) return "Далее: товары";
  if (wizard.step === 2) return "Далее: проверка";
  return saving.value ? "Сохраняем…" : "Сохранить партию";
});

watch(
  () => wizard.step,
  () => {
    void nextTick(() => bodyEl.value?.scrollTo({ top: 0 }));
  },
);

function goStep(step: 1 | 2 | 3): void {
  wizard.step = step;
}

function nextFromStep1(): void {
  if (validateStep1()) wizard.step = 2;
}

function nextFromStep2(): void {
  if (validateGoods()) wizard.step = 3;
}

function backStep(): void {
  if (wizard.step > 1) wizard.step = (wizard.step - 1) as 1 | 2;
}

function primary(): void {
  if (wizard.step === 1) {
    nextFromStep1();
    return;
  }
  if (wizard.step === 2) {
    nextFromStep2();
    return;
  }
  if (!validateStep1()) {
    wizard.step = 1;
    void nextTick(() => {
      const first = errors.cny ? "wizCny" : errors.byn ? "wizByn" : "wizQty";
      document.getElementById(first)?.focus();
    });
    return;
  }
  if (!validateGoods()) {
    wizard.step = 2;
    void nextTick(() => document.getElementById("wizBatch")?.focus());
    return;
  }
  submit();
}

function requestCancel(): void {
  if (dirty.value) cancelOpen.value = true;
  else closeAdd();
}

function confirmClose(): void {
  cancelOpen.value = false;
  closeAdd();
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
  dispose();
});
</script>

<template>
  <div class="wc-backdrop" @click.self="requestCancel">
    <section class="wc-sheet" role="dialog" aria-modal="true" :aria-labelledby="titleId">
      <div class="sheet-grabber" aria-hidden="true"></div>
      <header class="wc-head">
        <h1 :id="titleId" class="wc-title">Новая партия</h1>
        <button
          type="button"
          class="icon-btn subtle"
          aria-label="Закрыть мастер"
          @click="requestCancel"
        >
          <X :size="22" :stroke-width="2" />
        </button>
      </header>

      <div class="wc-tabs">
        <div class="seg-control" role="group" aria-label="Шаги мастера">
          <button
            v-for="item in STEPS"
            :key="item.step"
            type="button"
            :class="{ active: wizard.step === item.step }"
            :aria-pressed="wizard.step === item.step"
            @click="goStep(item.step)"
          >
            {{ item.step }} · {{ item.label }}
          </button>
        </div>
      </div>

      <div ref="bodyEl" class="scroll-area wc-body">
        <!-- Step 1 -->
        <div v-if="wizard.step === 1" class="wc-step">
          <h2 class="wc-step__title">Данные заказа</h2>
          <p class="wc-step__lead">
            Кому пришла партия и на какую сумму. Это понадобится для расчётов с заказчиком.
          </p>
          <div class="stack gap-4">
            <div class="field">
              <label class="field-label" for="wizCustomer">Заказчик</label>
              <div class="select-wrap">
                <select id="wizCustomer" v-model.number="wizard.customerId" class="select">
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
                    v-model="wizard.orderCNY"
                    class="input"
                    :class="{ invalid: errors.cny }"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="600"
                    :aria-invalid="errors.cny ? 'true' : undefined"
                    @input="clearError('cny')"
                  />
                  <p v-if="errors.cny" class="field-error" role="alert">{{ errors.cny }}</p>
                </div>
                <div class="stack gap-2">
                  <label class="field-label" for="wizByn">BYN *</label>
                  <input
                    id="wizByn"
                    v-model="wizard.orderBYN"
                    class="input"
                    :class="{ invalid: errors.byn }"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="78,00"
                    :aria-invalid="errors.byn ? 'true' : undefined"
                    @input="clearError('byn')"
                  />
                  <p v-if="errors.byn" class="field-error" role="alert">{{ errors.byn }}</p>
                </div>
              </div>
              <p class="field-hint">Обе суммы нужны для курса: BYN пересчитается в цены товаров.</p>
            </div>

            <div class="field">
              <label class="field-label" for="wizQty">Ожидаемое количество товаров</label>
              <input
                id="wizQty"
                v-model="wizard.expectedQty"
                class="input"
                :class="{ invalid: errors.qty }"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                placeholder="Например, 3"
                :aria-invalid="errors.qty ? 'true' : undefined"
                @input="clearError('qty')"
              />
              <p v-if="errors.qty" class="field-error" role="alert">{{ errors.qty }}</p>
              <p v-else class="field-hint">Сверим с количеством добавленных товаров.</p>
            </div>
          </div>
        </div>

        <!-- Step 2 -->
        <div v-else-if="wizard.step === 2" class="wc-step">
          <h2 class="wc-step__title">Товары</h2>
          <p class="wc-step__lead">
            Добавьте позиции списком. Цена указывается в CNY за штуку — BYN пересчитается по курсу
            заказа.
          </p>
          <div class="stack gap-4">
            <div class="field">
              <label class="field-label" for="wizBatch">Строки для добавления</label>
              <textarea
                id="wizBatch"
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
              <button type="button" class="text-btn" @click="fillExample">Вставить пример</button>
            </div>

            <p v-if="itemsError" class="field-error" role="alert">{{ itemsError }}</p>

            <div>
              <p class="wc-subhead">В партии · {{ totalQty }} шт</p>
              <div v-if="wizard.items.length" class="group">
                <div v-for="(item, index) in wizard.items" :key="item.id" class="wizard-item">
                  <div class="wizard-item__name-row">
                    <div class="wizard-item__name">{{ item.name }}</div>
                    <button
                      type="button"
                      class="wizard-item__remove"
                      :aria-label="`Удалить товар: ${item.name}`"
                      @click="removeItem(item.id)"
                    >
                      <Trash2 :size="18" :stroke-width="2" />
                    </button>
                  </div>
                  <div class="wizard-item__bottom">
                    <div class="wizard-item__meta">
                      {{ cny(item.priceCNY) }} × {{ item.quantity }} ·
                      {{ livePriceBYN(item.priceCNY, item.quantity) }}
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
              <p v-else class="caption wc-empty">Пока ничего не добавлено.</p>
            </div>
          </div>
        </div>

        <!-- Step 3 -->
        <div v-else class="wc-step">
          <h2 class="wc-step__title">Проверка</h2>
          <p class="wc-step__lead">
            Проверьте данные перед сохранением. Вкладки выше можно менять.
          </p>
          <div class="stack gap-3">
            <div v-if="mismatch" class="info-box warn">
              <AlertTriangle :size="16" :stroke-width="2" aria-hidden="true" />
              <span>
                Ожидалось {{ expectedQty }} шт, добавлено {{ totalQty }}. Количество отличается —
                проверьте товары.
              </span>
            </div>
            <div v-if="customer?.autoPaid" class="info-box">
              <Info :size="16" :stroke-width="2" aria-hidden="true" />
              <span>Заказчик «{{ customer.name }}» с автооплатой: покупки не образуют долг.</span>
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
                <span class="g-label">Ожидалось / добавлено</span>
                <span class="g-value">
                  {{ Number.isFinite(expectedQty) && expectedQty > 0 ? expectedQty : "—" }} /
                  {{ totalQty }} шт
                </span>
              </div>
              <div class="g-row">
                <span class="g-label">Товары по курсу</span>
                <span class="g-value">{{ cny(goodsCNY) }} · {{ money(goodsBYN) }}</span>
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
          </div>
        </div>
      </div>

      <footer class="wc-foot">
        <button
          v-if="wizard.step > 1"
          type="button"
          class="btn btn-neutral"
          :disabled="saving"
          @click="backStep"
        >
          Назад
        </button>
        <button type="button" class="btn btn-primary" :disabled="saving" @click="primary">
          {{ primaryLabel }}
        </button>
      </footer>
    </section>

    <ConfirmSheet
      :open="cancelOpen"
      title="Закрыть мастер?"
      message="Введённые данные не сохранятся."
      confirm-label="Закрыть"
      cancel-label="Продолжить"
      destructive
      @confirm="confirmClose"
      @cancel="cancelOpen = false"
    />
  </div>
</template>

<style scoped>
.wc-backdrop {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  width: 100%;
  height: 100%;
  background: var(--backdrop);
}
.wc-sheet {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: min(90dvh, 820px);
  background: var(--surface);
  border-radius: 24px 24px 0 0;
  box-shadow: var(--shadow-sheet);
  overflow: hidden;
}
.wc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
  padding: var(--sp-1) var(--sp-2) 0 var(--sp-4);
}
.wc-title {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.wc-tabs {
  padding: var(--sp-2) var(--sp-4) var(--sp-3);
  border-bottom: 1px solid var(--sep);
}
.wc-body {
  padding: 0 var(--sp-4);
}
.wc-step {
  padding-top: var(--sp-4);
  padding-bottom: var(--sp-5);
}
.wc-step__title {
  font-size: 24px;
  line-height: 1.15;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.wc-step__lead {
  margin: var(--sp-2) 0 var(--sp-4);
  font-size: 15px;
  line-height: 1.4;
  color: var(--text-2);
}
.wc-subhead {
  margin: 0 0 var(--sp-2) var(--sp-1);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-2);
}
.wc-empty {
  margin-top: var(--sp-2);
}
.wc-foot {
  flex: none;
  display: flex;
  gap: var(--sp-2);
  padding: var(--sp-3) var(--sp-4) calc(env(safe-area-inset-bottom, 0px) + var(--sp-3));
  border-top: 1px solid var(--sep);
  background: var(--surface);
}
.wc-foot .btn {
  flex: 1;
}
.wc-foot .btn-primary {
  flex: 2;
}
.wrap {
  flex-wrap: wrap;
}
</style>
