<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import {
  AlertTriangle,
  ChevronDown,
  Info,
  Minus,
  Plus,
  Trash2,
} from "@lucide/vue";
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
  addBatch,
  fillExample,
  changeQty,
  removeItem,
  submit,
  dispose,
  livePriceBYN,
} = useWizardForm();

const cancelOpen = ref(false);
const scrollEl = ref<HTMLElement | null>(null);

const summaryTop = computed(() => `${totalQty.value} шт · ${money(goodsBYN.value)}`);
const summarySub = computed(() => {
  if (
    !Number.isFinite(orderCNY.value) ||
    orderCNY.value <= 0 ||
    !Number.isFinite(orderBYN.value) ||
    orderBYN.value <= 0
  ) {
    return "Заполните суммы";
  }
  if (!wizard.items.length) return "Добавьте товары";
  if (mismatch.value) return `Ожидалось ${expectedQty.value} шт`;
  return "Готово к сохранению";
});

function requestCancel(): void {
  if (dirty.value) cancelOpen.value = true;
  else closeAdd();
}

function confirmClose(): void {
  cancelOpen.value = false;
  closeAdd();
}

function onSubmit(): void {
  submit();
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

void nextTick(() => scrollEl.value?.scrollTo({ top: 0 }));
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

    <div ref="scrollEl" class="scroll-area">
      <div class="page-gutter with-footer">
        <div class="task-header">
          <h1 class="task-title">Новая партия</h1>
          <p class="task-sub">
            Заполните заказ и добавьте товары. Проверка считается сразу — ошибки подсветятся
            рядом с полями.
          </p>
        </div>

        <form id="wizard-b-form" class="stack gap-6 b-form" novalidate @submit.prevent="onSubmit">
          <section aria-labelledby="b-order-label">
            <h2 id="b-order-label" class="section-label">1 · Заказ</h2>
            <div class="group">
              <div class="b-pad stack gap-4">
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
                        aria-describedby="bCnyError"
                        @input="clearError('cny')"
                      />
                      <p v-if="errors.cny" id="bCnyError" class="field-error" role="alert">
                        {{ errors.cny }}
                      </p>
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
                        aria-describedby="bBynError"
                        @input="clearError('byn')"
                      />
                      <p v-if="errors.byn" id="bBynError" class="field-error" role="alert">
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
                    v-model="wizard.expectedQty"
                    class="input"
                    :class="{ invalid: errors.qty }"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    placeholder="Например, 3"
                    :aria-invalid="errors.qty ? 'true' : undefined"
                    aria-describedby="bQtyError"
                    @input="clearError('qty')"
                  />
                  <p v-if="errors.qty" id="bQtyError" class="field-error" role="alert">
                    {{ errors.qty }}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section aria-labelledby="b-goods-label">
            <h2 id="b-goods-label" class="section-label">2 · Товары</h2>
            <div class="group">
              <div class="b-pad stack gap-3">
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
                  <button type="button" class="text-btn" @click="fillExample">
                    Вставить пример
                  </button>
                </div>
              </div>
            </div>

            <p v-if="itemsError" class="field-error mt-3" role="alert">{{ itemsError }}</p>

            <p class="b-subhead">
              В партии · {{ totalQty }} шт
            </p>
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
            <div v-else class="b-empty">
              <p class="b-empty__title">Пока ничего не добавлено</p>
              <p class="caption">Вставьте строки выше и нажмите «Добавить товары».</p>
            </div>
          </section>

          <section aria-labelledby="b-review-label">
            <h2 id="b-review-label" class="section-label">3 · Проверка</h2>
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
                <span>
                  Заказчик «{{ customer.name }}» с автооплатой: покупки не образуют долг.
                </span>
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
                  <span class="g-label">Товары по курсу</span>
                  <span class="g-value">
                    {{ cny(goodsCNY) }} · {{ money(goodsBYN) }}
                  </span>
                </div>
                <div class="g-row">
                  <span class="g-label">Ожидалось / добавлено</span>
                  <span class="g-value">
                    {{ Number.isFinite(expectedQty) && expectedQty > 0 ? expectedQty : "—" }} /
                    {{ totalQty }} шт
                  </span>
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
          </section>
        </form>
      </div>
    </div>

    <footer class="task-footer b-foot">
      <div class="b-summary">
        <span class="b-summary__top">{{ summaryTop }}</span>
        <span class="b-summary__sub">{{ summarySub }}</span>
      </div>
      <button
        type="button"
        class="btn btn-primary b-save"
        :disabled="saving"
        @click="onSubmit"
      >
        {{ saving ? "Сохраняем…" : "Сохранить партию" }}
      </button>
    </footer>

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
.b-pad {
  padding: var(--sp-4);
}
.b-form {
  gap: var(--sp-6);
}
.b-form section {
  min-width: 0;
}
.wrap {
  flex-wrap: wrap;
}
.b-subhead {
  margin: var(--sp-4) 0 var(--sp-2) var(--sp-1);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-2);
}
.b-empty {
  padding: var(--sp-4);
  border: 1px dashed var(--sep-strong);
  border-radius: 16px;
}
.b-empty__title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: var(--sp-1);
}
.b-foot {
  align-items: center;
}
.b-summary {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.b-summary__top {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.b-summary__sub {
  font-size: 13px;
  color: var(--text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.task-footer .b-save {
  flex: 0 0 auto;
  padding-inline: var(--sp-4);
}
</style>
