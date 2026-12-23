<script setup lang="ts">
import { computed, nextTick, reactive, ref, useId } from "vue";
import { ChevronLeft, ChevronRight, Info, Pencil } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import {
  cny,
  dateLong,
  dateParts,
  formatWeight,
  itemsWord,
  money,
  parcelsWord,
  statusLabel,
  type Parcel,
} from "./data";
import {
  back,
  customerBalance,
  customerById,
  customerWeightInParcel,
  db,
  goodsSummary,
  itemTotalBYN,
  parcelCustomerAmount,
  parcelCustomerItems,
  paymentOf,
  push,
  round2,
  shippingShare,
  togglePayment,
  updateCustomerName,
} from "./store";

const props = defineProps<{ id: number }>();

const customer = computed(() => customerById(props.id));
const balance = computed(() => customerBalance(props.id));

const statements = computed<Parcel[]>(() => {
  const ids = new Set(db.items.filter((i) => i.customerId === props.id).map((i) => i.parcelId));
  // oxlint-disable-next-line unicorn/no-array-sort
  return db.parcels.filter((p) => ids.has(p.id)).sort((a, b) => b.id - a.id);
});

const expanded = reactive<Record<number, boolean>>({});

function toggleFold(parcelId: number): void {
  expanded[parcelId] = !expanded[parcelId];
}

function initial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase();
}

function itemsFor(parcelId: number) {
  return parcelCustomerItems(parcelId, props.id);
}

function unitsFor(parcelId: number): number {
  return itemsFor(parcelId).reduce((sum, item) => sum + item.quantity, 0);
}

function weightFor(parcelId: number): string {
  const weight = customerWeightInParcel(parcelId, props.id);
  return weight > 0 ? formatWeight(weight) : "вес —";
}

function amountFor(parcelId: number): number {
  return parcelCustomerAmount(parcelId, props.id);
}

function shareFor(parcelId: number): number | null {
  return shippingShare(parcelId, props.id);
}

function payFor(parcelId: number) {
  return paymentOf(parcelId, props.id);
}

function goodsFor(parcelId: number) {
  return goodsSummary(parcelId, props.id);
}

function parcelStatusText(parcel: Parcel): string {
  return statusLabel(parcel.status);
}

function parcelDateText(parcel: Parcel): string {
  const iso = parcel.createdAt;
  return dateLong(iso);
}

function openParcel(parcelId: number): void {
  push({ kind: "parcel", id: parcelId });
}

const editOpen = ref(false);
const editTitleId = useId();
const nameDraft = ref("");
const nameError = ref("");
const nameInput = ref<HTMLInputElement | null>(null);

function openEdit(): void {
  nameDraft.value = customer.value?.name ?? "";
  nameError.value = "";
  editOpen.value = true;
}

function submitEdit(): void {
  const name = nameDraft.value.trim();
  if (!name) {
    nameError.value = "Имя не может быть пустым";
    nameInput.value?.focus();
    return;
  }
  if (db.customers.some((c) => c.id !== props.id && c.name.toLowerCase() === name.toLowerCase())) {
    nameError.value = "Заказчик с таким именем уже есть";
    nameInput.value?.focus();
    return;
  }
  updateCustomerName(props.id, name);
  editOpen.value = false;
}

function tracksOf(parcelId: number): string[] {
  return itemsFor(parcelId).flatMap((item) => item.trackNumbers.filter((t) => t.trim().length > 0));
}

function itemMeta(item: {
  quantity: number;
  priceBYN: number;
  priceCNY: number;
  weightsG: number[];
}): string {
  const weight = item.weightsG.length ? ` · ${item.weightsG.map((g) => `${g} г`).join(" + ")}` : "";
  return `${item.quantity} шт × ${money(item.priceBYN)} · ${cny(item.priceCNY * item.quantity)}${weight}`;
}

const summaryTotal = computed(() => round2(balance.value.debt + balance.value.paid));
const showEmpty = computed(() => !customer.value);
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
      <div class="page-gutter with-tabbar">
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
                <span class="nowrap">привезено {{ formatWeight(balance.weight) }}</span>
              </template>
            </p>
          </div>
        </div>

        <section class="section-tight" aria-labelledby="balance-label">
          <h2 id="balance-label" class="section-label">Баланс заказчика</h2>
          <div class="group">
            <div class="summary-debt">
              <span class="summary-debt__label">Долг</span>
              <span class="summary-debt__value" :class="{ ok: balance.debt === 0 }">
                {{ balance.debt > 0 ? money(balance.debt) : "Всё оплачено" }}
              </span>
            </div>
            <div class="summary-facts">
              <div class="summary-fact">
                <span class="summary-fact__label">Оплачено</span>
                <span class="summary-fact__value">{{ money(balance.paid) }}</span>
              </div>
              <div class="summary-fact">
                <span class="summary-fact__label">Всего начислено</span>
                <span class="summary-fact__value">{{ money(summaryTotal) }}</span>
              </div>
            </div>
          </div>
          <div v-if="customer.autoPaid" class="info-box mt-3">
            <Info :size="16" :stroke-width="2" aria-hidden="true" />
            <span>
              Автооплата: покупки этого заказчика не образуют долг и отмечаются оплаченными
              автоматически.
            </span>
          </div>
        </section>

        <section class="section" aria-labelledby="statements-label">
          <h2 id="statements-label" class="section-label">Посылки и оплаты</h2>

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
                    {{ parcelStatusText(parcel) }} · {{ parcelDateText(parcel) }}
                  </span>
                </span>
                <ChevronRight
                  :size="18"
                  :stroke-width="2"
                  class="chevron-muted"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                class="fold-row"
                :aria-expanded="expanded[parcel.id] ? 'true' : 'false'"
                @click="toggleFold(parcel.id)"
              >
                <ChevronRight
                  :size="16"
                  :stroke-width="2"
                  class="fold-chevron"
                  :class="{ open: expanded[parcel.id] }"
                  aria-hidden="true"
                />
                {{ itemsWord(unitsFor(parcel.id)) }} · {{ weightFor(parcel.id) }}
                <span class="fold-row__meta">{{ money(amountFor(parcel.id)) }}</span>
              </button>

              <div v-if="expanded[parcel.id]" class="fold-body">
                <div v-for="item in itemsFor(parcel.id)" :key="item.id" class="item-row">
                  <div class="item-top">
                    <span class="item-name">{{ item.name }}</span>
                    <span class="item-amount">{{ money(itemTotalBYN(item)) }}</span>
                  </div>
                  <div class="item-meta">{{ itemMeta(item) }}</div>
                </div>
                <div v-if="tracksOf(parcel.id).length" class="track-chips folded-tracks">
                  <span v-for="track in tracksOf(parcel.id)" :key="track" class="track-chip">
                    {{ track }}
                  </span>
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
                    @change="togglePayment(parcel.id, id, 'items')"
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
                    @change="togglePayment(parcel.id, id, 'shipping')"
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
              <div v-else class="auto-note">
                <Info :size="16" :stroke-width="2" aria-hidden="true" />
                <span>Автооплата — долг не образуется.</span>
              </div>
            </div>
          </div>

          <div v-else class="group">
            <div class="empty-inline">
              <p class="note-empty">У заказчика пока нет посылок и товаров.</p>
            </div>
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
          <label class="field-label" for="editCustomerName">Имя</label>
          <input
            id="editCustomerName"
            ref="nameInput"
            v-model="nameDraft"
            class="input"
            :class="{ invalid: nameError }"
            type="text"
            autocomplete="off"
            autofocus
            :aria-invalid="nameError ? 'true' : undefined"
            :aria-describedby="nameError ? 'editCustomerError' : undefined"
            @input="nameError = ''"
          />
          <p v-if="nameError" id="editCustomerError" class="field-error" role="alert">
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
.nowrap {
  white-space: nowrap;
}
.chevron-muted {
  color: var(--text-3);
}
.fold-chevron {
  transition: transform 180ms ease;
  color: var(--text-2);
}
.fold-chevron.open {
  transform: rotate(90deg);
}
.fold-body {
  border-top: 1px solid var(--sep);
}
.folded-tracks {
  padding: 0 var(--sp-4) var(--sp-3);
  margin-top: 0;
}
.empty-inline {
  padding: var(--sp-4);
}
@media (prefers-reduced-motion: reduce) {
  .fold-chevron {
    transition: none;
  }
}
</style>
