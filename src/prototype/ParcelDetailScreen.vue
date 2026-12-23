<script setup lang="ts">
import { computed, ref } from "vue";
import { Check, ChevronLeft, Ellipsis, Pencil } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import ParcelActionsSheet from "./ParcelActionsSheet.vue";
import ParcelAttachments from "./ParcelAttachments.vue";
import ParcelCalcFacts from "./ParcelCalcFacts.vue";
import ParcelCustomerPayCard from "./ParcelCustomerPayCard.vue";
import ShippingEditSheet from "./ShippingEditSheet.vue";
import WaybillForm from "./WaybillForm.vue";
import { dateLong, money } from "./data";
import { back } from "./store";
import { useParcelDetail } from "./useParcelDetail";

const props = defineProps<{ id: number }>();
const costsOpen = ref(false);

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
  rateText,
  statusText,
  toggle,
} = useParcelDetail(props.id);

const canEditCosts = computed(
  () =>
    next.value.action !== "waybill" &&
    next.value.action !== "tracks" &&
    next.value.action !== "ship",
);
const calcHint = computed(() =>
  parcel.value?.shippingCostBYN == null
    ? "после накладной"
    : `${rateText(invoiceRate.value)} · ${rateText(cleanRate.value)}`,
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
        <header class="hero-card hero-card--plain">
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
            Доставка {{ money(parcel.shippingCostBYN) }} · {{ rateText(invoiceRate) }} по накладной ·
            {{ rateText(cleanRate) }} по товарам
          </p>

          <div
            v-if="next.action !== 'none' && next.action !== 'waybill'"
            class="hero-action"
          >
            <button type="button" class="btn btn-primary btn-full" @click="runPrimary">
              {{ next.label }}
            </button>
          </div>
          <div v-if="canEditTracks" class="hero-links">
            <button type="button" class="text-btn" @click="openTracks">
              Изменить треки
            </button>
          </div>
        </header>

        <section class="note-compact" aria-labelledby="note-label">
          <div class="note-compact__head">
            <h2 id="note-label" class="section-label">Заметка</h2>
            <button type="button" class="text-btn" @click="openNote">
              <Pencil :size="14" :stroke-width="2" aria-hidden="true" />
              {{ parcel.note ? "Изменить" : "Добавить" }}
            </button>
          </div>
          <button
            v-if="parcel.note"
            type="button"
            class="note-compact__body"
            @click="openNote"
          >
            {{ parcel.note }}
          </button>
          <span v-else class="note-compact__empty">Без заметки</span>
        </section>

        <ParcelAttachments :id="id" compact />

        <section
          v-if="next.action === 'waybill'"
          class="compact-section"
          aria-labelledby="waybill-label"
        >
          <div class="pay-section-head">
            <h2 id="waybill-label" class="section-label">Отправка</h2>
          </div>
          <div class="hero-card">
            <WaybillForm :id="id" />
          </div>
        </section>

        <section class="compact-section" aria-labelledby="payments-label">
          <div class="pay-section-head">
            <h2 id="payments-label" class="section-label">Оплаты и товары</h2>
            <span class="pay-section-note">
              {{
                paidSummary.allPaid
                  ? "все оплачены"
                  : paidSummary.partial
                    ? `оплачено ${paidSummary.paid} из ${paidSummary.total}`
                    : `не оплачено · ${paidSummary.total}`
              }}
            </span>
          </div>
          <div class="pay-groups">
            <ParcelCustomerPayCard
              v-for="customer in customers"
              :key="customer.id"
              :parcel-id="id"
              :customer="customer"
              @toggle-item="toggleItem"
              @toggle-goods="toggle($event, 'items')"
              @toggle-shipping="toggle($event, 'shipping')"
            />
          </div>
        </section>

        <details class="detail-fold">
          <summary>
            <span>Расчёт и вес</span>
            <span class="detail-fold__hint">{{ calcHint }}</span>
          </summary>
          <div class="detail-fold__body">
            <ParcelCalcFacts :id="id" :editable="canEditCosts" @edit="costsOpen = true" />
          </div>
        </details>

        <details class="detail-fold">
          <summary>
            <span>История</span>
            <span class="detail-fold__hint">5 этапов</span>
          </summary>
          <div class="detail-fold__body">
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
        </details>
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
