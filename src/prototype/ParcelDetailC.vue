<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { Check, ChevronLeft, ChevronRight, Ellipsis, Info, Pencil } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import ParcelActionsSheet from "./ParcelActionsSheet.vue";
import ParcelAttachments from "./ParcelAttachments.vue";
import ReassignSheet from "./ReassignSheet.vue";
import ShippingEditSheet from "./ShippingEditSheet.vue";
import WaybillForm from "./WaybillForm.vue";
import { cny, dateLong, itemsWord, money } from "./data";
import { back } from "./store";
import { useParcelDetail } from "./useParcelDetail";

const props = defineProps<{ id: number }>();

const costsOpen = ref(false);
const showHistory = ref(false);
const expandedItems = reactive<Record<number, boolean>>({});

const {
  parcel,
  next,
  debt,
  itemsTotal,
  customers,
  homeWeightG,
  invoiceRate,
  cleanRate,
  backLabel,
  statusTone,
  heroLead,
  timeline,
  actionsOpen,
  reassignOpen,
  noteOpen,
  noteText,
  noteTitleId,
  openNote,
  submitNote,
  onDeleted,
  runPrimary,
  openTracks,
  canEditTracks,
  payFor,
  goodsFor,
  itemPaid,
  toggleItem,
  shareFor,
  customerUnits,
  customerAmount,
  customerDebt,
  customerItems,
  itemTracks,
  itemWeightsLabel,
  weightText,
  rateText,
  itemTotalText,
  itemBreakdownText,
  shippingPendingText,
  statusText,
  toggle,
  orderCny,
} = useParcelDetail(props.id);

const canEditCosts = computed(
  () =>
    next.value.action !== "waybill" &&
    next.value.action !== "tracks" &&
    next.value.action !== "ship",
);

function toggleItems(customerId: number): void {
  expandedItems[customerId] = !expandedItems[customerId];
}
</script>

<template>
  <div class="screen">
    <header class="nav-bar">
      <button type="button" class="nav-back" @click="back">
        <ChevronLeft :size="22" :stroke-width="2.2" aria-hidden="true" />
        <span>{{ backLabel }}</span>
      </button>
      <span class="nav-title">Посылка</span>
      <div class="nav-trailing">
        <button
          type="button"
          class="icon-btn subtle"
          aria-label="Действия с посылкой"
          aria-haspopup="dialog"
          @click="actionsOpen = true"
        >
          <Ellipsis :size="22" :stroke-width="2" />
        </button>
      </div>
    </header>

    <div v-if="parcel" class="scroll-area">
      <div class="page-gutter with-tabbar c-detail">
        <section class="work-panel" aria-labelledby="work-title">
          <div class="status-line">
            <span class="status-dot" :class="statusTone" aria-hidden="true"></span>
            <span>{{ statusText() }} · {{ dateLong(parcel.createdAt) }}</span>
          </div>
          <h1 id="work-title" class="work-title">Посылка №{{ id }}</h1>
          <p class="work-lead">{{ heroLead }}</p>

          <template v-if="next.action !== 'none' && next.action !== 'waybill'">
            <button type="button" class="btn btn-primary btn-full" @click="runPrimary">
              {{ next.label }}
            </button>
            <p class="work-caption">{{ next.caption }}</p>
          </template>
          <div v-else-if="next.action === 'none'" class="work-done-note">
            <Check :size="16" :stroke-width="2.5" aria-hidden="true" />
            <span>{{ next.label }} · {{ next.caption }}</span>
          </div>
          <button
            v-if="canEditTracks"
            type="button"
            class="text-btn c-tracks-edit"
            @click="openTracks"
          >
            Изменить треки
          </button>
        </section>

        <section class="section" aria-labelledby="c-note-title">
          <div class="section-head">
            <h2 id="c-note-title" class="section-label">Заметка</h2>
            <button type="button" class="text-btn" @click="openNote">
              <Pencil :size="14" :stroke-width="2" aria-hidden="true" />
              {{ parcel.note ? "Изменить" : "Добавить" }}
            </button>
          </div>
          <div class="group">
            <div class="note-row">
              <p v-if="parcel.note" class="note-text">{{ parcel.note }}</p>
              <p v-else class="note-empty">Без заметки</p>
            </div>
          </div>
        </section>

        <ParcelAttachments :id="id" />

        <section v-if="next.action === 'waybill'" class="section" aria-labelledby="c-waybill-title">
          <h2 id="c-waybill-title" class="section-label">Отправка</h2>
          <WaybillForm :id="id" />
        </section>

        <section class="section" aria-labelledby="c-summary-title">
          <div class="section-head">
            <h2 id="c-summary-title" class="section-label">Расчёт</h2>
            <button v-if="canEditCosts" type="button" class="text-btn" @click="costsOpen = true">
              Доставка и вес
            </button>
          </div>
          <div class="group">
            <div class="c-stats">
              <div class="c-stat">
                <span class="c-stat__label">Товары</span>
                <span class="c-stat__value">{{ money(itemsTotal) }}</span>
              </div>
              <div class="c-stat">
                <span class="c-stat__label">Доставка</span>
                <span class="c-stat__value">
                  {{ parcel.shippingCostBYN != null ? money(parcel.shippingCostBYN) : "—" }}
                </span>
              </div>
              <div class="c-stat">
                <span class="c-stat__label">Долг</span>
                <span class="c-stat__value" :class="{ 'c-stat__value--accent': debt > 0, ok: debt === 0 }">
                  {{
                    debt > 0
                      ? money(debt)
                      : parcel.shippingCostBYN != null
                        ? "Оплачено"
                        : "Нет долга"
                  }}
                </span>
              </div>
            </div>
            <div class="summary-facts c-rates">
              <div class="summary-fact">
                <span class="summary-fact__label">Вес по накладной</span>
                <span class="summary-fact__value">{{ weightText(parcel.weightG) }}</span>
              </div>
              <div class="summary-fact">
                <span class="summary-fact__label">За кг по накладной</span>
                <span class="summary-fact__value">{{ rateText(invoiceRate) }}</span>
              </div>
              <div class="summary-fact">
                <span class="summary-fact__label">Вес товаров (дома)</span>
                <span class="summary-fact__value">{{ weightText(homeWeightG) }}</span>
              </div>
              <div class="summary-fact">
                <span class="summary-fact__label">За кг по товарам</span>
                <span class="summary-fact__value">{{ rateText(cleanRate) }}</span>
              </div>
            </div>
          </div>
        </section>

        <section class="section" aria-labelledby="c-pay-title">
          <h2 id="c-pay-title" class="section-label">Оплаты</h2>

          <div v-for="customer in customers" :key="customer.id" class="group c-customer">
            <div class="customer-head">
              <span class="avatar" aria-hidden="true">{{ customer.name.slice(0, 1) }}</span>
              <div class="customer-head__body">
                <div class="customer-head__name">{{ customer.name }}</div>
                <div class="customer-head__meta">
                  {{ itemsWord(customerUnits(customer.id)) }} ·
                  {{ money(customerAmount(customer.id)) }}
                </div>
              </div>
              <span v-if="customer.autoPaid" class="meta-tag muted">Автооплата</span>
              <span v-else-if="customerDebt(customer.id) > 0" class="meta-tag accent">
                Долг {{ money(customerDebt(customer.id)) }}
              </span>
              <span v-else class="meta-tag ok">Оплачено</span>
            </div>

            <template v-if="!customer.autoPaid">
              <label class="check-row" :class="{ 'is-paid': goodsFor(customer.id).allPaid }">
                <input
                  type="checkbox"
                  class="check-box"
                  :indeterminate="goodsFor(customer.id).partial"
                  :checked="goodsFor(customer.id).allPaid"
                  :aria-label="`Товары оплачены: ${customer.name}`"
                  @change="toggle(customer.id, 'items')"
                />
                <span class="check-body">
                  <span class="check-title">Товары оплачены</span>
                  <span class="check-note" :class="{ ok: goodsFor(customer.id).allPaid }">
                    {{
                      goodsFor(customer.id).allPaid
                        ? "Оплачено"
                        : goodsFor(customer.id).partial
                          ? `Оплачено ${goodsFor(customer.id).paidCount} из ${goodsFor(customer.id).itemCount}`
                          : "Ожидает оплаты"
                    }}
                  </span>
                </span>
                <span class="check-amount">{{ money(customerAmount(customer.id)) }}</span>
              </label>
              <label
                class="check-row"
                :class="{
                  'is-paid': payFor(customer.id).shippingPaid && shareFor(customer.id) != null,
                  locked: shareFor(customer.id) == null,
                }"
              >
                <input
                  type="checkbox"
                  class="check-box"
                  :checked="payFor(customer.id).shippingPaid && shareFor(customer.id) != null"
                  :disabled="shareFor(customer.id) == null"
                  :aria-label="`Доставка оплачена: ${customer.name}`"
                  @change="toggle(customer.id, 'shipping')"
                />
                <span class="check-body">
                  <span class="check-title">Доставка оплачена</span>
                  <span
                    class="check-note"
                    :class="{ ok: shareFor(customer.id) != null && payFor(customer.id).shippingPaid }"
                  >
                    {{
                      shareFor(customer.id) == null
                        ? shippingPendingText()
                        : payFor(customer.id).shippingPaid
                          ? "Оплачено"
                          : "Ожидает оплаты"
                    }}
                  </span>
                </span>
                <span class="check-amount">
                  {{ shareFor(customer.id) == null ? "—" : money(shareFor(customer.id) ?? 0) }}
                </span>
              </label>
            </template>
            <div v-else class="auto-note">
              <Info :size="16" :stroke-width="2" aria-hidden="true" />
              <span>Автооплата: покупки заказчика не образуют долг.</span>
            </div>

            <button
              type="button"
              class="c-fold"
              :aria-expanded="expandedItems[customer.id] ? 'true' : 'false'"
              @click="toggleItems(customer.id)"
            >
              <ChevronRight
                :size="16"
                :stroke-width="2"
                class="c-fold__chevron"
                :class="{ open: expandedItems[customer.id] }"
                aria-hidden="true"
              />
              {{ itemsWord(customerUnits(customer.id)) }} · {{ money(customerAmount(customer.id)) }}
              <span class="c-fold__tail">
                {{ expandedItems[customer.id] ? "Скрыть товары" : "Показать товары" }}
              </span>
            </button>

            <div v-if="expandedItems[customer.id]" class="c-items">
              <div
                v-for="item in customerItems(customer.id)"
                :key="item.id"
                class="item-row paid-item"
                :class="{ 'is-paid': itemPaid(item) }"
              >
                <label class="item-check" :class="{ locked: customer.autoPaid }">
                  <input
                    type="checkbox"
                    class="check-box"
                    :checked="itemPaid(item)"
                    :disabled="customer.autoPaid"
                    :aria-label="`${itemPaid(item) ? 'Оплачено' : 'Отметить оплату'}: ${item.name}`"
                    @change="toggleItem(item.id)"
                  />
                </label>
                <div class="paid-item__body">
                  <div class="item-top">
                    <span class="item-name">{{ item.name }}</span>
                    <span class="item-amount">{{ itemTotalText(item) }}</span>
                  </div>
                  <div class="item-meta">
                    {{ item.quantity }} шт × {{ cny(item.priceCNY) }} · заказ {{ cny(orderCny(item)) }}
                    <template v-if="itemWeightsLabel(item)"> · {{ itemWeightsLabel(item) }}</template>
                  </div>
                  <div v-if="itemBreakdownText(item)" class="item-delivery">
                    {{ itemBreakdownText(item) }}
                  </div>
                  <div v-if="itemTracks(item).length" class="track-chips">
                    <span v-for="track in itemTracks(item)" :key="track" class="track-chip">
                      {{ track }}
                    </span>
                  </div>
                  <div v-else class="track-chips">
                    <span class="track-chip warn">Треки не заполнены</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="section" aria-labelledby="c-more-title">
          <h2 id="c-more-title" class="section-label">История</h2>
          <div class="group">
            <button
              type="button"
              class="c-fold c-fold--top"
              :aria-expanded="showHistory ? 'true' : 'false'"
              @click="showHistory = !showHistory"
            >
              <ChevronRight
                :size="16"
                :stroke-width="2"
                class="c-fold__chevron"
                :class="{ open: showHistory }"
                aria-hidden="true"
              />
              Этапы посылки
              <span class="c-fold__tail">{{ showHistory ? "Скрыть" : "Показать" }}</span>
            </button>
            <div v-if="showHistory" class="c-history">
              <div
                v-for="step in timeline"
                :key="step.label"
                class="timeline-row"
                :class="{ done: step.done }"
              >
                <span class="timeline-dot" aria-hidden="true">
                  <Check v-if="step.done" :size="12" :stroke-width="3" />
                </span>
                <span class="timeline-label">{{ step.label }}</span>
                <span class="timeline-date">{{ step.date ? dateLong(step.date) : "—" }}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <div v-else class="scroll-area">
      <div class="empty-state">
        <p class="empty-title">Посылка не найдена</p>
        <p class="empty-text">Возможно, она была удалена.</p>
        <button type="button" class="btn btn-tonal" @click="back">Назад</button>
      </div>
    </div>

    <ParcelActionsSheet
      :open="actionsOpen"
      :parcel-id="id"
      context="detail"
      @close="actionsOpen = false"
      @edit-note="openNote"
      @reassign="reassignOpen = true"
      @deleted="onDeleted"
    />
    <ReassignSheet :open="reassignOpen" :parcel-id="id" @close="reassignOpen = false" />
    <ShippingEditSheet :open="costsOpen" :id="id" @close="costsOpen = false" />
    <AppSheet :open="noteOpen" :labelledby="noteTitleId" @close="noteOpen = false">
      <h1 :id="noteTitleId" class="sheet-title">Заметка к посылке</h1>
      <p class="sheet-desc">Видна только вам. Можно отменить сразу после сохранения.</p>
      <form class="stack gap-4 mt-4" @submit.prevent="submitNote">
        <div class="field">
          <label class="field-label" for="detailCNoteInput">Текст заметки</label>
          <textarea
            id="detailCNoteInput"
            v-model="noteText"
            class="textarea"
            rows="4"
            placeholder="Например: коробка помята, упаковка целая"
            autofocus
          ></textarea>
        </div>
        <div class="sheet-actions" style="margin-top: 0">
          <button type="submit" class="sheet-btn primary">Сохранить</button>
          <button type="button" class="sheet-btn" @click="noteOpen = false">Отмена</button>
        </div>
      </form>
    </AppSheet>
  </div>
</template>

<style scoped>
.c-detail {
  padding-top: var(--sp-4);
}
.work-panel {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  padding: var(--sp-4);
  border-radius: 16px;
  background: var(--surface);
}
.work-title {
  font-size: 28px;
  line-height: 1.12;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.work-lead {
  font-size: 15px;
  line-height: 1.4;
  color: var(--text-2);
  margin-bottom: var(--sp-2);
}
.work-caption {
  font-size: 13px;
  color: var(--text-2);
  text-align: center;
}
.work-done-note {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  font-size: 15px;
  font-weight: 500;
  color: var(--ok);
}
.c-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.c-stat {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  padding: var(--sp-3);
  min-width: 0;
}
.c-stat + .c-stat {
  border-left: 1px solid var(--sep);
}
.c-stat__label {
  font-size: 13px;
  color: var(--text-2);
}
.c-stat__value {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.c-stat__value--accent {
  color: var(--tint-strong);
}
.c-stat__value.ok {
  color: var(--ok);
}
.c-rates {
  border-top: 1px solid var(--sep);
}
.c-customer + .c-customer {
  margin-top: var(--sp-3);
}
.c-fold {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  width: 100%;
  min-height: 44px;
  padding: 0 var(--sp-4);
  border: 0;
  border-top: 1px solid var(--sep);
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
  text-align: left;
}
.c-fold--top {
  border-top: 0;
  font-size: 15px;
  color: var(--text);
}
.c-fold:active {
  background: var(--fill);
}
.c-fold__chevron {
  transition: transform 180ms ease;
  color: var(--text-2);
}
.c-tracks-edit {
  margin-top: var(--sp-3);
  align-self: center;
}
.c-fold__chevron.open {
  transform: rotate(90deg);
}
.c-fold__tail {
  margin-left: auto;
  font-weight: 500;
  color: var(--text-3);
  white-space: nowrap;
}
.c-items {
  border-top: 1px solid var(--sep);
}
.c-history {
  border-top: 1px solid var(--sep);
  padding: 0 var(--sp-4);
}
.c-history .timeline-row {
  padding-inline: 0;
}
@media (prefers-reduced-motion: reduce) {
  .c-fold__chevron {
    transition: none;
  }
}
</style>
