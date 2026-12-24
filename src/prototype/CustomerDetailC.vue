<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronLeft, ChevronRight, Info, Pencil } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import {
  dateLong,
  dateParts,
  formatWeight,
  itemsWord,
  money,
  parcelsWord,
  statusLabel,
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
  unitsFor,
  amountFor,
  shareFor,
  payFor,
  goodsFor,
  toggle,
  openEdit,
  submitEdit,
} = useCustomerDetail(props.id);

const tab = ref<"debt" | "parcels">("debt");
const totalCharged = computed(() => round2(balance.value.debt + balance.value.paid));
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
      <div class="page-gutter with-tabbar cc">
        <div class="customer-hero">
          <span class="avatar lg" aria-hidden="true">{{ initial(customer.name) }}</span>
          <div class="customer-hero__body">
            <h1 class="customer-hero__name">{{ customer.name }}</h1>
            <p class="customer-hero__meta">
              <span class="nowrap">{{ itemsWord(balance.units) }}</span>
              <span aria-hidden="true"> · </span>
              <span class="nowrap">{{ parcelsWord(balance.parcelsCount) }}</span>
              <template v-if="balance.weight > 0">
                <span aria-hidden="true"> · </span>
                <span class="nowrap">{{ formatWeight(balance.weight) }}</span>
              </template>
            </p>
          </div>
        </div>

        <div class="cc-tabs">
          <div class="seg-control" role="group" aria-label="Раздел заказчика">
            <button
              type="button"
              :class="{ active: tab === 'debt' }"
              :aria-pressed="tab === 'debt'"
              @click="tab = 'debt'"
            >
              Долг
            </button>
            <button
              type="button"
              :class="{ active: tab === 'parcels' }"
              :aria-pressed="tab === 'parcels'"
              @click="tab = 'parcels'"
            >
              Посылки · {{ statements.length }}
            </button>
          </div>
        </div>

        <section v-if="tab === 'debt'" aria-labelledby="cc-debt-label">
          <h2 id="cc-debt-label" class="section-label">Баланс</h2>
          <div class="cc-debt" :class="{ 'cc-debt--ok': balance.debt === 0 }">
            <span class="cc-debt__label">Долг заказчика</span>
            <span class="cc-debt__value">
              {{
                balance.debt > 0
                  ? money(balance.debt)
                  : customer.autoPaid
                    ? "Без долга"
                    : "Всё оплачено"
              }}
            </span>
            <div class="cc-debt__meta">
              <span class="cc-debt__meta-item"> Оплачено <b>{{ money(balance.paid) }}</b> </span>
              <span class="cc-debt__meta-item"> Начислено <b>{{ money(totalCharged) }}</b> </span>
            </div>
          </div>

          <div v-if="customer.autoPaid" class="info-box mt-3">
            <Info :size="16" :stroke-width="2" aria-hidden="true" />
            <span>
              Автооплата: покупки этого заказчика не образуют долг и отмечаются оплаченными
              автоматически.
            </span>
          </div>

          <template v-else>
            <h2 class="section-label mt-6">Оплаты по посылкам</h2>
            <div v-if="statements.length">
              <div v-for="parcel in statements" :key="parcel.id" class="statement">
                <button type="button" class="statement-head" @click="openParcel(parcel.id)">
                  <span class="date-block">
                    <span class="date-day">{{ dateParts(parcel.createdAt).day }}</span>
                    <span class="date-month">{{ dateParts(parcel.createdAt).month }}</span>
                  </span>
                  <span class="statement-head__body">
                    <span class="statement-head__title">Посылка №{{ parcel.id }}</span>
                    <span class="statement-head__sub">
                      {{ statusLabel(parcel.status) }} · {{ dateLong(parcel.createdAt) }}
                    </span>
                  </span>
                  <ChevronRight
                    :size="18"
                    :stroke-width="2"
                    class="cc-chevron"
                    aria-hidden="true"
                  />
                </button>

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
              </div>
            </div>
            <div v-else class="group cc-empty">
              <p class="note-empty">У заказчика пока нет посылок и товаров.</p>
            </div>
          </template>
        </section>

        <section v-else aria-labelledby="cc-parcels-label">
          <h2 id="cc-parcels-label" class="section-label">Все посылки · {{ statements.length }}</h2>
          <div v-if="statements.length" class="group">
            <button
              v-for="parcel in statements"
              :key="parcel.id"
              type="button"
              class="cc-parcel-row"
              @click="openParcel(parcel.id)"
            >
              <span class="date-block">
                <span class="date-day">{{ dateParts(parcel.createdAt).day }}</span>
                <span class="date-month">{{ dateParts(parcel.createdAt).month }}</span>
              </span>
              <span class="cc-parcel-body">
                <span class="cc-parcel-title">Посылка №{{ parcel.id }}</span>
                <span class="cc-parcel-sub">{{ statusLabel(parcel.status) }}</span>
              </span>
              <span class="cc-parcel-amount">
                <b>{{ money(amountFor(parcel.id)) }}</b>
                <small>{{ itemsWord(unitsFor(parcel.id)) }}</small>
              </span>
              <ChevronRight :size="18" :stroke-width="2" class="cc-chevron" aria-hidden="true" />
            </button>
          </div>
          <div v-else class="group cc-empty">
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
          <label class="field-label" for="ccEditCustomerName">Имя</label>
          <input
            id="ccEditCustomerName"
            ref="nameInput"
            v-model="nameDraft"
            class="input"
            :class="{ invalid: nameError }"
            type="text"
            autocomplete="off"
            autofocus
            :aria-invalid="nameError ? 'true' : undefined"
            :aria-describedby="nameError ? 'ccEditCustomerError' : undefined"
            @input="nameError = ''"
          />
          <p v-if="nameError" id="ccEditCustomerError" class="field-error" role="alert">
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
.cc {
  padding-top: var(--sp-4);
}
.nowrap {
  white-space: nowrap;
}
.cc-tabs {
  position: sticky;
  top: 0;
  z-index: 4;
  margin: 0 calc(var(--sp-4) * -1) var(--sp-4);
  padding: var(--sp-2) var(--sp-4) var(--sp-3);
  background: color-mix(in srgb, var(--bg) 92%, transparent);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  backdrop-filter: blur(16px) saturate(160%);
}
.cc-debt {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  padding: var(--sp-4);
  border-radius: 16px;
  border: 0;
  background: var(--surface);
}
.cc-debt--ok {
  background: var(--surface);
}
.cc-debt__label {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-2);
}
.cc-debt__value {
  font-size: 36px;
  line-height: 1.05;
  font-weight: 700;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  color: var(--tint-strong);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cc-debt--ok .cc-debt__value {
  color: var(--ok);
  font-size: 28px;
}
.cc-debt__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-1) var(--sp-4);
  padding-top: var(--sp-2);
  border-top: 1px solid var(--sep);
  font-size: 13px;
  color: var(--text-2);
}
.cc-debt--ok .cc-debt__meta {
  border-top-color: var(--sep);
}
.cc-debt__meta-item b {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  font-variant-numeric: tabular-nums;
  margin-left: var(--sp-1);
}
.cc-chevron {
  flex: none;
  color: var(--text-3);
}
.cc-empty {
  padding: var(--sp-4);
}
.cc-parcel-row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  width: 100%;
  min-height: 68px;
  padding: var(--sp-3) var(--sp-4);
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
}
.cc-parcel-row + .cc-parcel-row {
  border-top: 1px solid var(--sep);
}
.cc-parcel-row:active {
  background: var(--fill);
}
.cc-parcel-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.cc-parcel-title {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cc-parcel-sub {
  font-size: 13px;
  color: var(--text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cc-parcel-amount {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--sp-1);
}
.cc-parcel-amount b {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.cc-parcel-amount small {
  font-size: 12px;
  color: var(--text-2);
  white-space: nowrap;
}
@media (max-width: 360px) {
  .cc-parcel-amount {
    display: none;
  }
}
</style>
