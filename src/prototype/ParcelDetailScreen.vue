<script setup lang="ts">
import { ref } from "vue";
import { Check, ChevronLeft, Ellipsis, Info, Pencil } from "@lucide/vue";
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
  shareFor,
  customerUnits,
  customerAmount,
  customerDebt,
  customerItems,
  initial,
  goodsFor,
  itemPaid,
  toggleItem,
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
      <div class="page-gutter detail-body with-tabbar">
        <div class="detail-hero">
          <div class="status-line">
            <span class="status-dot" :class="statusTone" aria-hidden="true"></span>
            <span>{{ statusText() }}</span>
            <span aria-hidden="true">·</span>
            <span>создана {{ dateLong(parcel.createdAt) }}</span>
          </div>
          <h1 class="detail-title">Посылка №{{ id }}</h1>
          <p class="detail-lead">{{ heroLead }}</p>

          <div v-if="next.action !== 'none' && next.action !== 'waybill'" class="primary-action">
            <button type="button" class="btn btn-primary btn-full" @click="runPrimary">
              {{ next.label }}
            </button>
            <span class="primary-action__caption">{{ next.caption }}</span>
          </div>
          <div v-else-if="next.action === 'none'" class="info-box ok mt-4">
            <Check :size="16" :stroke-width="2.5" aria-hidden="true" />
            <span>{{ next.label }} · {{ next.caption }}</span>
          </div>
          <button
            v-if="canEditTracks"
            type="button"
            class="text-btn tracks-edit"
            @click="openTracks"
          >
            Изменить треки
          </button>
        </div>

        <section class="section note-section" aria-labelledby="note-label">
          <div class="section-head">
            <h2 id="note-label" class="section-label">Заметка</h2>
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

        <section v-if="next.action === 'waybill'" class="section" aria-labelledby="waybill-label">
          <h2 id="waybill-label" class="section-label">Отправка</h2>
          <WaybillForm :id="id" />
        </section>

        <section class="section" aria-labelledby="money-label">
          <div class="section-head">
            <h2 id="money-label" class="section-label">Расчёт</h2>
            <button
              v-if="next.action !== 'waybill' && next.action !== 'tracks' && next.action !== 'ship'"
              type="button"
              class="text-btn"
              @click="costsOpen = true"
            >
              Доставка и вес
            </button>
          </div>
          <div class="group">
            <div class="summary-debt">
              <span class="summary-debt__label">Долг по посылке</span>
              <span class="summary-debt__value" :class="{ ok: debt === 0 }">
                {{
                  debt > 0
                    ? money(debt)
                    : parcel.shippingCostBYN != null
                      ? "Всё оплачено"
                      : "Нет долга"
                }}
              </span>
            </div>
            <div class="summary-facts">
              <div class="summary-fact">
                <span class="summary-fact__label">Товары</span>
                <span class="summary-fact__value">{{ money(itemsTotal) }}</span>
              </div>
              <div class="summary-fact">
                <span class="summary-fact__label">Доставка</span>
                <span class="summary-fact__value">
                  {{ parcel.shippingCostBYN != null ? money(parcel.shippingCostBYN) : "—" }}
                </span>
              </div>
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

        <section class="section" aria-labelledby="goods-label">
          <h2 id="goods-label" class="section-label">Товары и оплаты</h2>
          <div v-for="customer in customers" :key="customer.id" class="group">
            <div class="customer-head">
              <span class="avatar" aria-hidden="true">{{ initial(customer.name) }}</span>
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
                  {{ item.quantity }} шт × {{ money(item.priceBYN) }} · заказ
                  {{ cny(orderCny(item)) }}
                  <template v-if="itemWeightsLabel(item)"> · {{ itemWeightsLabel(item) }}</template>
                </div>
                <div v-if="itemBreakdownText(item)" class="item-delivery">
                  {{ itemBreakdownText(item) }}
                </div>
                <div v-if="itemTracks(item).length" class="track-chips">
                  <span v-for="code in itemTracks(item)" :key="code" class="track-chip">
                    {{ code }}
                  </span>
                </div>
                <div v-else class="track-chips">
                  <span class="track-chip warn">Треки не заполнены</span>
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
                    :class="{
                      ok: shareFor(customer.id) != null && payFor(customer.id).shippingPaid,
                    }"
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
              <span>Автооплата: покупки этого заказчика не образуют долг.</span>
            </div>
          </div>
        </section>

        <section class="section" aria-labelledby="history-label">
          <h2 id="history-label" class="section-label">История</h2>
          <div class="group">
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
          <label class="field-label" for="parcelNoteInput">Текст заметки</label>
          <textarea
            id="parcelNoteInput"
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
