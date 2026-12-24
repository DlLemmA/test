<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { Check, ChevronDown, ChevronLeft, Ellipsis, Info, Pencil } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import ParcelActionsSheet from "./ParcelActionsSheet.vue";
import ParcelAttachments from "./ParcelAttachments.vue";
import ParcelCalcFacts from "./ParcelCalcFacts.vue";
import ParcelPaymentItem from "./ParcelPaymentItem.vue";
import ShippingEditSheet from "./ShippingEditSheet.vue";
import WaybillForm from "./WaybillForm.vue";
import { dateLong, money, type Customer } from "./data";
import { back } from "./store";
import { useParcelDetail } from "./useParcelDetail";

const props = defineProps<{ id: number }>();
type DetailTab = "pay" | "calc" | "history";
const tab = ref<DetailTab>("pay");
const costsOpen = ref(false);
const expanded = reactive<Record<number, boolean>>({});

const {
  parcel,
  next,
  debt,
  customers,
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
  toggleItem,
  payFor,
  goodsFor,
  shareFor,
  customerAmount,
  customerDebt,
  customerItems,
  rateText,
  statusText,
  toggle,
} = useParcelDetail(props.id);

function initial(customer: Customer): string {
  return customer.name.trim().slice(0, 1).toUpperCase();
}
function goodsNote(customer: Customer): string {
  const goods = goodsFor(customer.id);
  return goods.partial ? `${goods.paidCount} из ${goods.itemCount}` : "";
}
function toggleGoods(customerId: number): void {
  expanded[customerId] = !expanded[customerId];
}

const canEditCosts = computed(
  () =>
    next.value.action !== "waybill" &&
    next.value.action !== "tracks" &&
    next.value.action !== "ship",
);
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
      <div class="page-gutter detail-compact with-tabbar">
        <header class="hero-card">
          <div class="hero-status">
            <span class="status-dot" :class="statusTone" aria-hidden="true"></span>
            <span>{{ statusText() }} · {{ dateLine }}</span>
          </div>
          <h1 class="hero-title">Посылка №{{ id }}</h1>
          <p class="hero-lead">{{ heroLead }}</p>

          <div class="hero-money">
            <span class="hero-money__debt" :class="debt > 0 ? 'accent' : 'ok'">
              {{
                debt > 0
                  ? `Долг ${money(debt)}`
                  : parcel.shippingCostBYN != null
                    ? "Всё оплачено"
                    : "Нет долга"
              }}
            </span>
            <span class="hero-money__meta">
              {{
                paidSummary.allPaid
                  ? "Все товары оплачены"
                  : paidSummary.partial
                    ? `Оплачено ${paidSummary.paid} из ${paidSummary.total} товаров`
                    : "Товары не оплачены"
              }}
            </span>
          </div>
          <p v-if="parcel.shippingCostBYN != null" class="hero-rates">
            Доставка {{ money(parcel.shippingCostBYN) }} · {{ rateText(invoiceRate) }} по накладной
            · {{ rateText(cleanRate) }} по товарам
          </p>

          <div v-if="next.action !== 'none' && next.action !== 'waybill'" class="hero-action">
            <button type="button" class="btn btn-primary btn-full" @click="runPrimary">
              {{ next.label }}
            </button>
          </div>
          <div v-if="canEditTracks" class="hero-links">
            <button type="button" class="text-btn" @click="openTracks">Изменить треки</button>
          </div>
        </header>

        <section class="note-compact" aria-labelledby="c-note-label">
          <div class="note-compact__head">
            <h2 id="c-note-label" class="section-label">Заметка</h2>
            <button type="button" class="text-btn" @click="openNote">
              <Pencil :size="14" :stroke-width="2" aria-hidden="true" />
              {{ parcel.note ? "Изменить" : "Добавить" }}
            </button>
          </div>
          <button v-if="parcel.note" type="button" class="note-compact__body" @click="openNote">
            {{ parcel.note }}
          </button>
          <span v-else class="note-compact__empty">Без заметки</span>
        </section>

        <ParcelAttachments :id="id" compact />

        <section
          v-if="next.action === 'waybill'"
          class="compact-section"
          aria-labelledby="c-waybill-label"
        >
          <div class="pay-section-head">
            <h2 id="c-waybill-label" class="section-label">Отправка</h2>
          </div>
          <div class="hero-card">
            <WaybillForm :id="id" />
          </div>
        </section>

        <div class="view-tabs" role="tablist" aria-label="Разделы посылки">
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'pay'"
            :class="{ active: tab === 'pay' }"
            @click="tab = 'pay'"
          >
            Оплаты
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'calc'"
            :class="{ active: tab === 'calc' }"
            @click="tab = 'calc'"
          >
            Расчёт
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'history'"
            :class="{ active: tab === 'history' }"
            @click="tab = 'history'"
          >
            История
          </button>
        </div>

        <div v-if="tab === 'pay'" class="compact-tabs-body" role="tabpanel" aria-label="Оплаты">
          <div class="pay-groups">
            <div v-for="customer in customers" :key="customer.id" class="pay-card">
              <div class="customer-row c-customer-row">
                <span class="avatar" aria-hidden="true">{{ initial(customer) }}</span>
                <div class="customer-row__body">
                  <div class="customer-row__name">{{ customer.name }}</div>
                </div>
                <span v-if="customer.autoPaid" class="meta-tag muted">Автооплата</span>
                <span v-else-if="customerDebt(customer.id) > 0" class="meta-tag accent">
                  Долг {{ money(customerDebt(customer.id)) }}
                </span>
                <span v-else class="meta-tag ok">Оплачено</span>
              </div>

              <button
                type="button"
                class="goods-toggle"
                :aria-expanded="expanded[customer.id] ? 'true' : 'false'"
                @click="toggleGoods(customer.id)"
              >
                <span class="goods-toggle__title">Товары</span>
                <span class="goods-toggle__action">
                  {{ expanded[customer.id] ? "свернуть" : "развернуть" }}
                  <ChevronDown
                    :size="16"
                    :stroke-width="2"
                    class="goods-toggle__chevron"
                    :class="{ open: expanded[customer.id] }"
                    aria-hidden="true"
                  />
                </span>
              </button>

              <div v-if="expanded[customer.id]" class="c-goods-list">
                <ParcelPaymentItem
                  v-for="item in customerItems(customer.id)"
                  :key="item.id"
                  :item="item"
                  :parcel-id="id"
                  :disabled="customer.autoPaid"
                  @toggle="toggleItem"
                />
              </div>

              <template v-if="!customer.autoPaid">
                <label class="pay-check-row" :class="{ 'is-paid': goodsFor(customer.id).allPaid }">
                  <input
                    type="checkbox"
                    class="check-box"
                    :indeterminate="goodsFor(customer.id).partial"
                    :checked="goodsFor(customer.id).allPaid"
                    :aria-label="`Товары оплачены: ${customer.name}`"
                    @change="toggle(customer.id, 'items')"
                  />
                  <span class="pay-check-row__text">
                    <span>
                      <b>Товары оплачены</b>
                      <template v-if="goodsNote(customer)"> · {{ goodsNote(customer) }}</template>
                    </span>
                  </span>
                  <span class="pay-check-row__amount">{{
                    money(customerAmount(customer.id))
                  }}</span>
                </label>

                <label
                  class="pay-check-row"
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
                  <span class="pay-check-row__text">
                    <span><b>Доставка оплачена</b></span>
                  </span>
                  <span class="pay-check-row__amount">
                    {{ shareFor(customer.id) == null ? "—" : money(shareFor(customer.id) ?? 0) }}
                  </span>
                </label>
              </template>
              <div v-else class="auto-note">
                <Info :size="16" :stroke-width="2" aria-hidden="true" />
                <span>Автооплата: товары и доставка оплачиваются автоматически.</span>
              </div>
            </div>
          </div>
        </div>

        <div
          v-else-if="tab === 'calc'"
          class="compact-tabs-body"
          role="tabpanel"
          aria-label="Расчёт"
        >
          <div class="pay-card">
            <ParcelCalcFacts :id="id" :editable="canEditCosts" @edit="costsOpen = true" />
          </div>
        </div>

        <div v-else class="compact-tabs-body" role="tabpanel" aria-label="История">
          <div class="pay-card c-history-list">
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
      @deleted="onDeleted"
    />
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
.c-history-list {
  padding: 0 var(--sp-4);
}
.c-customer-row {
  min-height: 56px;
}
.goods-toggle {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  width: 100%;
  min-height: 48px;
  padding: var(--sp-2) var(--sp-4);
  border: 0;
  border-top: 1px solid var(--sep);
  background: transparent;
  color: var(--text);
  text-align: left;
}
.goods-toggle:active {
  background: var(--fill);
}
.goods-toggle__title {
  font-size: 14px;
  font-weight: 600;
}
.goods-toggle__action {
  margin-left: auto;
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-2);
}
.goods-toggle__chevron {
  transition: transform 150ms ease;
}
.goods-toggle__chevron.open {
  transform: rotate(180deg);
}
.c-goods-list .pay-item:first-child {
  border-top: 0;
}
</style>
