<script setup lang="ts">
import {
  ChevronLeft,
  ChevronRight,
  Info,
  Pencil,
} from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import {
  dateParts,
  formatWeight,
  itemsWord,
  money,
  parcelsWord,
  statusLabel,
  type Parcel,
} from "./data";
import { back, round2 } from "./store";
import { useCustomerDetail } from "./useCustomerDetail";

const props = defineProps<{ id: number }>();

const {
  customer,
  balance,
  statements,
  editOpen,
  editTitleId,
  nameDraft,
  nameError,
  nameInput,
  initial,
  openParcel,
  itemsFor,
  amountFor,
  shareFor,
  payFor,
  goodsFor,
  toggle,
  itemMeta,
  itemAmountLabel,
  openEdit,
  submitEdit,
} = useCustomerDetail(props.id);

function dateFull(iso: string): string {
  return `${dateParts(iso).day} ${dateParts(iso).month} ${iso.slice(0, 4)}`;
}

function parcelSub(parcel: Parcel): string {
  return `${statusLabel(parcel.status)} · ${dateFull(parcel.createdAt)}`;
}

const totalCharged = () => round2(balance.value.debt + balance.value.paid);
</script>

<template>
  <div class="screen">
    <header class="nav-bar">
      <button type="button" class="nav-back" @click="back">
        <ChevronLeft :size="22" :stroke-width="2.2" aria-hidden="true" />
        <span>Заказчики</span>
      </button>
      <span class="nav-title">Заказчик</span>
      <div class="nav-trailing">
        <button
          type="button"
          class="icon-btn subtle"
          aria-label="Изменить имя заказчика"
          @click="openEdit"
        >
          <Pencil :size="18" :stroke-width="2" />
        </button>
      </div>
    </header>

    <div v-if="customer" class="scroll-area">
      <div class="page-gutter with-tabbar cb">
        <header class="cb-head">
          <span class="avatar lg" aria-hidden="true">{{ initial(customer.name) }}</span>
          <div class="cb-head__body">
            <h1 class="cb-name">{{ customer.name }}</h1>
            <p class="cb-meta">
              <span class="nowrap">{{ itemsWord(balance.units) }}</span>
              <span aria-hidden="true"> · </span>
              <span class="nowrap">{{ parcelsWord(balance.parcelsCount) }}</span>
              <template v-if="balance.weight > 0">
                <span aria-hidden="true"> · </span>
                <span class="nowrap">{{ formatWeight(balance.weight) }}</span>
              </template>
            </p>
          </div>
        </header>

        <div class="cb-summary" role="group" aria-label="Баланс заказчика">
          <div class="cb-sum">
            <span class="cb-sum__label">Долг</span>
            <span class="cb-sum__value cb-sum__value--accent" :class="{ ok: balance.debt === 0 }">
              {{ balance.debt > 0 ? money(balance.debt) : "0,00 BYN" }}
            </span>
          </div>
          <div class="cb-sum">
            <span class="cb-sum__label">Оплачено</span>
            <span class="cb-sum__value">{{ money(balance.paid) }}</span>
          </div>
          <div class="cb-sum">
            <span class="cb-sum__label">Начислено</span>
            <span class="cb-sum__value">{{ money(totalCharged()) }}</span>
          </div>
        </div>

        <div v-if="customer.autoPaid" class="info-box mt-3">
          <Info :size="16" :stroke-width="2" aria-hidden="true" />
          <span>
            Автооплата: покупки этого заказчика не образуют долг и отмечаются оплаченными
            автоматически.
          </span>
        </div>

        <section aria-labelledby="cb-statement-label" class="cb-statement">
          <div class="cb-statement__head">
            <h2 id="cb-statement-label" class="section-label">Выписка по посылкам</h2>
            <span class="cb-statement__count">{{ statements.length }}</span>
          </div>

          <div v-if="statements.length">
            <article v-for="parcel in statements" :key="parcel.id" class="cb-parcel">
              <button type="button" class="cb-parcel__head" @click="openParcel(parcel.id)">
                <span class="cb-date" aria-hidden="true">
                  <b>{{ dateParts(parcel.createdAt).day }}</b>
                  <small>{{ dateParts(parcel.createdAt).month }}</small>
                </span>
                <span class="cb-parcel__title-wrap">
                  <span class="cb-parcel__title">Посылка №{{ parcel.id }}</span>
                  <span class="cb-parcel__sub">{{ parcelSub(parcel) }}</span>
                </span>
                <ChevronRight :size="18" :stroke-width="2" class="cb-chevron" aria-hidden="true" />
              </button>

              <div class="cb-items">
                <div v-for="item in itemsFor(parcel.id)" :key="item.id" class="cb-item">
                  <div class="item-top">
                    <span class="item-name">{{ item.name }}</span>
                    <span class="item-amount">{{ itemAmountLabel(item) }}</span>
                  </div>
                  <div class="item-meta">{{ itemMeta(item) }}</div>
                  <div
                    v-if="item.trackNumbers.some((track) => track.trim().length > 0)"
                    class="track-chips"
                  >
                    <span
                      v-for="track in item.trackNumbers.filter((track) => track.trim())"
                      :key="track"
                      class="track-chip"
                    >
                      {{ track }}
                    </span>
                  </div>
                </div>
              </div>

              <template v-if="!customer.autoPaid">
                <label class="check-row" :class="{ 'is-paid': goodsFor(parcel.id).allPaid }">
                  <input
                    type="checkbox"
                    class="check-box"
                    :indeterminate="goodsFor(parcel.id).partial"
                    :checked="goodsFor(parcel.id).allPaid"
                    :aria-label="`Товары оплачены: посылка №${parcel.id}`"
                    @change="toggle(parcel.id, 'items')"
                  />
                  <span class="check-body">
                    <span class="check-title">Товары оплачены</span>
                    <span class="check-note" :class="{ ok: goodsFor(parcel.id).allPaid }">
                      {{
                        goodsFor(parcel.id).allPaid
                          ? "Оплачено"
                          : goodsFor(parcel.id).partial
                            ? `Оплачено ${goodsFor(parcel.id).paidCount} из ${goodsFor(parcel.id).itemCount}`
                            : "Ожидает оплаты"
                      }}
                    </span>
                  </span>
                  <span class="check-amount">{{ money(amountFor(parcel.id)) }}</span>
                </label>

                <label
                  class="check-row"
                  :class="{
                    'is-paid': payFor(parcel.id).shippingPaid && shareFor(parcel.id) != null,
                    locked: shareFor(parcel.id) == null,
                  }"
                >
                  <input
                    type="checkbox"
                    class="check-box"
                    :checked="payFor(parcel.id).shippingPaid && shareFor(parcel.id) != null"
                    :disabled="shareFor(parcel.id) == null"
                    :aria-label="`Доставка оплачена: посылка №${parcel.id}`"
                    @change="toggle(parcel.id, 'shipping')"
                  />
                  <span class="check-body">
                    <span class="check-title">Доставка оплачена</span>
                    <span
                      class="check-note"
                      :class="{ ok: shareFor(parcel.id) != null && payFor(parcel.id).shippingPaid }"
                    >
                      {{
                        shareFor(parcel.id) == null
                          ? parcel.status === "done"
                            ? "Цена доставки не задана"
                            : "Станет известна после обработки"
                          : payFor(parcel.id).shippingPaid
                            ? "Оплачено"
                            : "Ожидает оплаты"
                      }}
                    </span>
                  </span>
                  <span class="check-amount">
                    {{ shareFor(parcel.id) == null ? "—" : money(shareFor(parcel.id) ?? 0) }}
                  </span>
                </label>
              </template>
              <div v-else class="auto-note cb-auto">
                <Info :size="16" :stroke-width="2" aria-hidden="true" />
                <span>Автооплата — долг не образуется.</span>
              </div>
            </article>
          </div>

          <div v-else class="cb-empty">
            <p class="note-empty">У заказчика пока нет посылок и товаров.</p>
          </div>
        </section>
      </div>
    </div>

    <div v-else class="scroll-area">
      <div class="empty-state">
        <p class="empty-title">Заказчик не найден</p>
        <button type="button" class="btn btn-tonal" @click="back">К списку</button>
      </div>
    </div>

    <AppSheet :open="editOpen" :labelledby="editTitleId" @close="editOpen = false">
      <h1 :id="editTitleId" class="sheet-title">Имя заказчика</h1>
      <p class="sheet-desc">Обновится во всех посылках и расчётах.</p>
      <form class="stack gap-4 mt-4" novalidate @submit.prevent="submitEdit">
        <div class="field">
          <label class="field-label" for="cbEditCustomerName">Имя</label>
          <input
            id="cbEditCustomerName"
            ref="nameInput"
            v-model="nameDraft"
            class="input"
            :class="{ invalid: nameError }"
            type="text"
            autocomplete="off"
            autofocus
            :aria-invalid="nameError ? 'true' : undefined"
            :aria-describedby="nameError ? 'cbEditCustomerError' : undefined"
            @input="nameError = ''"
          />
          <p v-if="nameError" id="cbEditCustomerError" class="field-error" role="alert">
            {{ nameError }}
          </p>
        </div>
        <div class="sheet-actions" style="margin-top: 0">
          <button type="submit" class="sheet-btn primary">Сохранить</button>
          <button type="button" class="sheet-btn" @click="editOpen = false">Отмена</button>
        </div>
      </form>
    </AppSheet>
  </div>
</template>

<style scoped>
.cb {
  padding-top: var(--sp-4);
}
.nowrap {
  white-space: nowrap;
}
.cb-head {
  display: flex;
  align-items: center;
  gap: var(--sp-4);
  padding-bottom: var(--sp-4);
  border-bottom: 1px solid var(--sep);
}
.cb-head__body {
  flex: 1;
  min-width: 0;
}
.cb-name {
  font-size: 28px;
  line-height: 1.1;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.cb-meta {
  margin-top: var(--sp-2);
  font-size: 15px;
  line-height: 1.35;
  color: var(--text-2);
}
.cb-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: var(--sp-4);
  border-top: 1px solid var(--sep-strong);
  border-bottom: 1px solid var(--sep);
}
.cb-sum {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  padding: var(--sp-3) var(--sp-2);
  min-width: 0;
}
.cb-sum:first-child {
  padding-left: 0;
}
.cb-sum + .cb-sum {
  border-left: 1px solid var(--sep);
  padding-left: var(--sp-3);
}
.cb-sum__label {
  font-size: 13px;
  color: var(--text-2);
}
.cb-sum__value {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cb-sum__value--accent {
  color: var(--tint-strong);
}
.cb-sum__value--accent.ok {
  color: var(--ok);
}
.cb-statement {
  margin-top: var(--sp-6);
}
.cb-statement__head {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}
.cb-statement__count {
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  min-height: 24px;
  margin: 0 0 var(--sp-2) 0;
  padding: 0 var(--sp-1);
  border-radius: 999px;
  background: var(--fill);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 700;
}
.cb-parcel {
  border-top: 1px solid var(--sep-strong);
  padding-top: var(--sp-2);
  padding-bottom: var(--sp-5);
}
.cb-parcel + .cb-parcel {
  margin-top: var(--sp-2);
}
.cb-parcel__head {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  width: 100%;
  min-height: 56px;
  padding: var(--sp-2) 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
}
.cb-parcel__head:active {
  background: var(--fill);
}
.cb-date {
  flex: none;
  width: 32px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1;
}
.cb-date b {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}
.cb-date small {
  margin-top: var(--sp-1);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-3);
}
.cb-parcel__title-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.cb-parcel__title {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.cb-parcel__sub {
  font-size: 13px;
  color: var(--text-2);
}
.cb-chevron {
  flex: none;
  color: var(--text-3);
}
.cb-items {
  border-top: 1px solid var(--sep);
}
.cb-item {
  padding: var(--sp-3) 0;
}
.cb-item + .cb-item {
  border-top: 1px solid var(--sep);
}
.cb-item .track-chips {
  margin-top: var(--sp-2);
}
.cb .check-row {
  padding: 12px 0;
}
.cb-auto {
  padding-inline: 0;
}
.cb-empty {
  padding: var(--sp-4) 0;
  border-top: 1px solid var(--sep);
}
</style>
