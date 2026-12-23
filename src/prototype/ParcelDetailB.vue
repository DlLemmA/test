<script setup lang="ts">
import { ref } from "vue";
import { ArrowRight, Check, ChevronLeft, Ellipsis, Info, Pencil } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import ParcelActionsSheet from "./ParcelActionsSheet.vue";
import ParcelAttachments from "./ParcelAttachments.vue";
import ReassignSheet from "./ReassignSheet.vue";
import ShippingEditSheet from "./ShippingEditSheet.vue";
import WaybillForm from "./WaybillForm.vue";
import { cny, dateLong, dateParts, itemsWord, money } from "./data";
import { back } from "./store";
import { useParcelDetail } from "./useParcelDetail";

const props = defineProps<{ id: number }>();

const costsOpen = ref(false);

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
  initial,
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

function canEditCosts(): boolean {
  return next.value.action !== "waybill" && next.value.action !== "tracks" && next.value.action !== "ship";
}

function shortDate(iso: string | undefined): string {
  if (!iso) return "—";
  const parts = dateParts(iso);
  return `${parts.day} ${parts.month}`;
}

function shortStepLabel(label: string): string {
  if (label === "Запрошена") return "Запрос";
  if (label === "Отправлена") return "Отправка";
  return label;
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
      <div class="page-gutter with-tabbar wb">
        <header class="wb-head">
          <span class="wb-kicker">Посылка</span>
          <h1 class="wb-number">№{{ id }}</h1>
          <p class="wb-status">
            <span class="status-dot" :class="statusTone" aria-hidden="true"></span>
            {{ statusText() }} · создана {{ dateLong(parcel.createdAt) }}
          </p>
        </header>

        <dl class="wb-meta">
          <div class="wb-meta__cell">
            <dt>Вес по накладной</dt>
            <dd>{{ weightText(parcel.weightG) }}</dd>
          </div>
          <div class="wb-meta__cell">
            <dt>Вес товаров (дома)</dt>
            <dd>{{ weightText(homeWeightG) }}</dd>
          </div>
          <div class="wb-meta__cell">
            <dt>Отправлена</dt>
            <dd>{{ parcel.shippedAt ? dateLong(parcel.shippedAt) : "—" }}</dd>
          </div>
          <div class="wb-meta__cell">
            <dt>Получена</dt>
            <dd>{{ parcel.receivedAt ? dateLong(parcel.receivedAt) : "—" }}</dd>
          </div>
        </dl>

        <div v-if="next.action !== 'none' && next.action !== 'waybill'" class="wb-next">
          <div class="wb-next__copy">
            <span class="wb-next__kicker">Следующий шаг</span>
            <p class="wb-next__text">{{ next.caption }}</p>
          </div>
          <button type="button" class="btn btn-primary btn-full" @click="runPrimary">
            {{ next.label }}
            <ArrowRight :size="18" :stroke-width="2.2" aria-hidden="true" />
          </button>
        </div>
        <div v-else-if="next.action === 'waybill'" class="info-box mt-4">
          <Info :size="16" :stroke-width="2" aria-hidden="true" />
          <span>Ожидаем накладную — заполните стоимость посылки и вес в разделе «Отправка».</span>
        </div>
        <div v-else class="info-box ok mt-4">
          <Check :size="16" :stroke-width="2.5" aria-hidden="true" />
          <span>{{ next.label }} · {{ next.caption }}</span>
        </div>
        <button
          v-if="canEditTracks"
          type="button"
          class="text-btn wb-tracks-edit"
          @click="openTracks"
        >
          Изменить треки
        </button>

        <section class="section" aria-labelledby="wb-note">
          <div class="section-head">
            <h2 id="wb-note" class="section-label">Заметка</h2>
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

        <section v-if="next.action === 'waybill'" class="section" aria-labelledby="wb-waybill">
          <h2 id="wb-waybill" class="section-label">Отправка</h2>
          <WaybillForm :id="id" />
        </section>

        <section class="section" aria-labelledby="wb-calc">
          <div class="section-head">
            <h2 id="wb-calc" class="section-label">Расчёт</h2>
            <button v-if="canEditCosts()" type="button" class="text-btn" @click="costsOpen = true">
              Доставка и вес
            </button>
          </div>
          <dl class="wb-table">
            <div class="wb-row">
              <dt>Товары</dt>
              <dd>{{ money(itemsTotal) }}</dd>
            </div>
            <div class="wb-row">
              <dt>Доставка</dt>
              <dd>{{ parcel.shippingCostBYN != null ? money(parcel.shippingCostBYN) : "—" }}</dd>
            </div>
            <div class="wb-row">
              <dt>За кг по накладной</dt>
              <dd>{{ rateText(invoiceRate) }}</dd>
            </div>
            <div class="wb-row">
              <dt>За кг по товарам</dt>
              <dd>{{ rateText(cleanRate) }}</dd>
            </div>
            <div class="wb-row wb-row--total">
              <dt>Долг по посылке</dt>
              <dd :class="{ ok: debt === 0 }">
                {{
                  debt > 0
                    ? money(debt)
                    : parcel.shippingCostBYN != null
                      ? "Всё оплачено"
                      : "Нет долга"
                }}
              </dd>
            </div>
          </dl>
        </section>

        <section class="section" aria-labelledby="wb-goods">
          <h2 id="wb-goods" class="section-label">Товары и оплаты</h2>
          <div v-for="customer in customers" :key="customer.id" class="wb-customer">
            <div class="wb-customer__head">
              <span class="wb-customer__name">{{ customer.name }}</span>
              <span class="wb-customer__meta">
                {{ itemsWord(customerUnits(customer.id)) }} · {{ money(customerAmount(customer.id)) }}
              </span>
              <span v-if="customer.autoPaid" class="meta-tag muted">Автооплата</span>
              <span v-else-if="customerDebt(customer.id) > 0" class="meta-tag accent">
                Долг {{ money(customerDebt(customer.id)) }}
              </span>
              <span v-else class="meta-tag ok">Оплачено</span>
            </div>

            <div class="wb-items">
              <div
                v-for="item in customerItems(customer.id)"
                :key="item.id"
                class="wb-item paid-item"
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
                  <div class="wb-item__top">
                    <span class="wb-item__name">{{ item.name }}</span>
                    <span class="wb-item__amount">{{ itemTotalText(item) }}</span>
                  </div>
                  <p class="wb-item__meta">
                    {{ item.quantity }} шт × {{ cny(item.priceCNY) }} · заказ {{ cny(orderCny(item)) }}
                    <template v-if="itemWeightsLabel(item)"> · {{ itemWeightsLabel(item) }}</template>
                  </p>
                  <p v-if="itemBreakdownText(item)" class="item-delivery">
                    {{ itemBreakdownText(item) }}
                  </p>
                  <div class="wb-tracks">
                    <template v-if="itemTracks(item).length">
                      <span v-for="track in itemTracks(item)" :key="track" class="track-chip">
                        {{ track }}
                      </span>
                    </template>
                    <span v-else class="track-chip warn">Треки не заполнены</span>
                  </div>
                </div>
              </div>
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
          </div>
        </section>

        <section class="section" aria-labelledby="wb-history">
          <h2 id="wb-history" class="section-label">История</h2>
          <ol class="wb-steps">
            <li
              v-for="step in timeline"
              :key="step.label"
              class="wb-step"
              :class="{ done: step.done }"
            >
              <span class="wb-step__dot" aria-hidden="true">
                <Check v-if="step.done" :size="12" :stroke-width="3" />
              </span>
              <span class="wb-step__label">{{ shortStepLabel(step.label) }}</span>
              <span class="wb-step__date">{{ shortDate(step.date) }}</span>
            </li>
          </ol>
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
          <label class="field-label" for="wbNoteInput">Текст заметки</label>
          <textarea
            id="wbNoteInput"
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
.wb {
  padding-top: var(--sp-4);
}
.wb-head {
  padding-bottom: var(--sp-4);
}
.wb-kicker {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-2);
}
.wb-number {
  margin-top: var(--sp-1);
  font-size: 44px;
  line-height: 1;
  font-weight: 700;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
}
.wb-status {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  margin-top: var(--sp-3);
  font-size: 15px;
  color: var(--text-2);
}
.wb-meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin: var(--sp-4) 0 0;
  background: var(--surface);
  border-radius: 16px;
  overflow: hidden;
}
.wb-meta__cell {
  padding: var(--sp-3) var(--sp-4);
  min-width: 0;
}
.wb-meta__cell:nth-child(2n) {
  border-left: 1px solid var(--sep);
}
.wb-meta__cell:nth-child(n + 3) {
  border-top: 1px solid var(--sep);
}
.wb-meta__cell dt {
  font-size: 13px;
  color: var(--text-2);
}
.wb-meta__cell dd {
  margin: var(--sp-1) 0 0;
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.wb-next {
  margin-top: var(--sp-4);
  padding: var(--sp-4);
  border-radius: 16px;
  background: var(--surface);
}
.wb-next__kicker {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-2);
}
.wb-next__text {
  margin: var(--sp-1) 0 var(--sp-3);
  font-size: 15px;
  line-height: 1.4;
  color: var(--text);
}
.wb-table {
  margin: 0;
  background: var(--surface);
  border-radius: 16px;
  padding: 0 var(--sp-4);
  overflow: hidden;
}
.wb-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3) 0;
  font-size: 15px;
}
.wb-row + .wb-row {
  border-top: 1px solid var(--sep);
}
.wb-row dt {
  color: var(--text-2);
}
.wb-row dd {
  margin: 0;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.wb-row--total dd {
  color: var(--tint-strong);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.wb-row--total dd.ok {
  color: var(--ok);
  font-size: 17px;
}
.wb-customer {
  margin-top: var(--sp-4);
  background: var(--surface);
  border-radius: 16px;
  overflow: hidden;
}
.wb-customer + .wb-customer {
  margin-top: var(--sp-3);
}
.wb-customer__head {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  flex-wrap: wrap;
  padding: var(--sp-3) var(--sp-4);
  border-bottom: 1px solid var(--sep);
}
.wb-customer__name {
  font-size: 15px;
  font-weight: 600;
}
.wb-customer__meta {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.wb-item {
  padding: var(--sp-3) var(--sp-4);
}
.wb-item + .wb-item {
  border-top: 1px solid var(--sep);
}
.wb-item__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
}
.wb-item__name {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
}
.wb-item__amount {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.wb-item__meta {
  margin-top: var(--sp-1);
  font-size: 13px;
  line-height: 1.35;
  color: var(--text-2);
}
.wb-tracks {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
}
.wb-tracks-edit {
  margin-top: var(--sp-3);
}
.wb-steps {
  display: grid;  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--sp-1);
  margin: 0;
  padding: 0;
  list-style: none;
  background: var(--surface);
  border-radius: 16px;
  padding: var(--sp-3) var(--sp-4);
}
.wb-step {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-1);
  min-width: 0;
}
.wb-step__dot {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  border: 2px solid var(--sep-strong);
  display: grid;
  place-items: center;
  color: transparent;
  background: var(--surface);
}
.wb-step.done .wb-step__dot {
  background: var(--tint);
  border-color: var(--tint);
  color: var(--on-tint);
}
.wb-step__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
  line-height: 1.2;
}
.wb-step.done .wb-step__label {
  color: var(--text);
}
.wb-step__date {
  font-size: 12px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
