<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useQueryCache } from "@pinia/colada";
import { customerKeys, parcelKeys } from "@/core/queryKeys";
import { byn, t } from "@/core/utils";
import {
  ITEM_FORMS,
  PARCEL_IN_FORMS,
} from "@/features/parcels/kernel/presentation/ParcelPresentation";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import RefreshBar from "@/features/shared/ui/RefreshBar.vue";
import CustomerMark from "@/features/customers/kernel/presentation/CustomerMark.vue";
import { customerDetailDeps } from "./CustomerDetailDeps";
import { useCustomerDetail } from "./useCustomerDetail";

const route = useRoute();
const router = useRouter();
const queryCache = useQueryCache();
const {
  phase,
  refreshing,
  missing,
  screen,
  refresh,
  retryFeedback,
  toggleGoods,
  toggleShipping,
  toggleItemPayment,
} = useCustomerDetail(
  Number(route.params.customerId),
  customerDetailDeps(() => void router.push({ name: "people" })),
);

onMounted(() => void refresh());
async function sync(): Promise<void> {
  await queryCache.invalidateQueries({ key: ["parcels"] });
  await queryCache.invalidateQueries({ key: ["customers"] });
  await refresh();
}

// The controller decides what failed; the view only moves focus.
const actionErrorEl = useTemplateRef<HTMLDivElement>("actionErrorEl");
watch(
  () => screen.feedback,
  (value) => {
    if (value.message) void nextTick(() => actionErrorEl.value?.focus());
  },
);

function rollbackOnFailure(promise: Promise<boolean>, event: Event): void {
  const input = event.target as HTMLInputElement;
  const checked = input.checked;
  void promise.then((ok) => {
    if (!ok) input.checked = !checked;
  });
}

function goodsChanged(event: Event, parcelId: number): void {
  rollbackOnFailure(
    toggleGoods(parcelId, (event.target as HTMLInputElement).checked).then(async (ok) => {
      if (ok) await sync();
      return ok;
    }),
    event,
  );
}

function shippingChanged(event: Event, parcelId: number): void {
  rollbackOnFailure(
    toggleShipping(parcelId, (event.target as HTMLInputElement).checked).then(async (ok) => {
      if (ok) await sync();
      return ok;
    }),
    event,
  );
}

function itemChanged(event: Event, parcelId: number, itemId: number): void {
  rollbackOnFailure(
    toggleItemPayment(parcelId, itemId, (event.target as HTMLInputElement).checked).then(
      async (ok) => {
        if (ok) await sync();
        return ok;
      },
    ),
    event,
  );
}
</script>

<template>
  <RefreshBar v-if="refreshing && phase === 'ready'" />
  <ScreenState
    v-if="phase === 'loading'"
    kind="loading"
    skeleton="detail"
    title="Загружаем заказчика…"
  />
  <ScreenState
    v-else-if="phase === 'error'"
    kind="error"
    message="Не удалось загрузить заказчика. Проверьте соединение и попробуйте ещё раз."
    action-label="Повторить"
    @action="refresh()"
  />
  <ScreenState v-else-if="missing" kind="empty" title="Заказчик не найден" />
  <div v-else-if="screen.facts" class="page page-customer-detail">
    <div class="detail-topbar">
      <RouterLink class="text-btn" id="backToCustomers" :to="{ name: 'people' }">
        <AppIcon name="chevronLeft" /> Все заказчики
      </RouterLink>
    </div>

    <section class="detail-hero" :class="{ 'is-self': screen.facts.isSelf }">
      <CustomerMark :customer="screen.facts.customer" variant="avatar" />
      <div class="detail-hero__body min-w-0">
        <div class="detail-hero__title-row"><h1>{{ screen.facts.label }}</h1></div>
        <p class="detail-hero__next">
          {{ screen.facts.isSelf ? "Мой профиль" : "Заказчик" }}
        </p>
        <p class="detail-hero__facts">
          {{ t(ITEM_FORMS, screen.facts.itemsCount) }} в
          {{ t(PARCEL_IN_FORMS, screen.facts.parcelsCount) }}
          <span v-if="screen.facts.broughtWeight" class="detail-hero__weight">
            · привезено {{ screen.facts.broughtWeight }}
          </span>
        </p>
      </div>
    </section>

    <div
      v-if="screen.feedback.message"
      ref="actionErrorEl"
      class="inline-error"
      role="alert"
      tabindex="-1"
    >
      <span>{{ screen.feedback.message }}</span>
      <button v-if="screen.feedback.retry" type="button" class="text-btn" @click="retryFeedback()">
        Повторить
      </button>
    </div>

    <p class="customer-summary__title">Баланс заказчика</p>
    <div class="check-list customer-summary">
      <div class="check-row"><span>Оплачено</span><b>{{ byn(screen.facts.balance.paid) }}</b></div>
      <div
        class="check-row check-row--total"
        :class="screen.facts.balance.remaining > 0 ? 'is-debt' : 'is-paid'"
      >
        <span>{{
          screen.facts.balance.remaining > 0
            ? screen.facts.isSelf
              ? "Остаток"
              : "Долг"
            : "Всё оплачено"
        }}</span>
        <b>{{ byn(Math.abs(screen.facts.balance.remaining)) }}</b>
      </div>
    </div>
    <p v-if="screen.facts.isSelf" class="customer-note">«Я» — считаем потрачено по всем посылкам</p>

    <template v-if="screen.facts.parcelsCount">
      <section
        v-for="entry in screen.facts.entries"
        :key="entry.id"
        class="section customer-statement"
      >
        <div class="parcel-entry parcel-line" :data-status="entry.parcel.status">
          <div class="parcel-entry__date" :title="entry.view.date.title">
            <b>{{ entry.view.date.day }}</b>
            <span>{{ entry.view.date.month }}</span>
          </div>
          <div class="parcel-entry__body min-w-0">
            <div class="parcel-entry__head">
              <b :title="entry.view.title">{{ entry.view.title }}</b>
            </div>
            <div class="parcel-entry__hint customer-parcel-hint">
              <span class="customer-parcel-hint__text">{{ entry.view.nextStep }}</span>
              <span class="parcel-debt" :class="entry.debtClass">{{ entry.debtLabel }}</span>
            </div>
          </div>
          <RouterLink
            class="btn-icon btn-primary"
            :data-open-parcel="entry.id"
            :aria-label="`Открыть посылку ${entry.parcel.name || `Посылка №${entry.id}`}`"
            :to="{ name: 'parcel', params: { parcelId: String(entry.id) } }"
          >
            <AppIcon name="arrowRight" />
          </RouterLink>
        </div>

        <div class="pay-row">
          <label class="pay-summary">
            <input
              type="checkbox"
              class="pay-summary__input"
              :data-toggle-goods="entry.id"
              :checked="entry.payment.goodsPaid"
              :indeterminate="entry.payment.goodsIndeterminate"
              :disabled="screen.facts.isSelf"
              @change="goodsChanged($event, entry.id)"
            />
            <span class="pay-summary__body">
              <span class="pay-summary__label">Товары оплачены</span>
              <span class="pay-summary__note">без доставки</span>
            </span>
            <span class="pay-summary__amount">{{ byn(entry.payment.share.goods.owed) }}</span>
          </label>
        </div>

        <div class="pay-row pay-row--delivery">
          <label class="pay-summary pay-summary--delivery">
            <input
              type="checkbox"
              class="pay-summary__input"
              :data-toggle-shipping="entry.id"
              :checked="entry.payment.hasDelivery && entry.payment.deliveryPaid"
              :disabled="screen.facts.isSelf || !entry.payment.hasDelivery"
              @change="shippingChanged($event, entry.id)"
            />
            <span class="pay-summary__body">
              <span class="pay-summary__label">Доставка оплачена</span>
              <span class="pay-summary__note">
                {{
                  screen.facts.isSelf
                    ? "учтено в общем остатке"
                    : entry.payment.hasDelivery
                      ? "включена в цены товаров"
                      : "цена не задана"
                }}
              </span>
            </span>
            <span class="pay-summary__amount">{{
              entry.payment.hasDelivery ? byn(entry.payment.share.delivery.owed) : "—"
            }}</span>
          </label>
        </div>

        <details class="customer-items-fold">
          <summary class="customer-items-fold__summary">
            <AppIcon name="chevronRight" />
            <span>{{ t(ITEM_FORMS, entry.items.length) }}</span>
            <span class="customer-items-fold__meta">
              {{ entry.itemsWeightG > 0 ? `${entry.itemsWeightG} г` : "вес —" }} ·
              {{ byn(entry.payment.share.goods.owed) }}
            </span>
          </summary>
          <div class="customer-items">
            <label v-for="row in entry.items" :key="row.item.id" class="item-check">
              <input
                type="checkbox"
                :data-toggle-payment="row.item.id"
                :data-parcel="entry.id"
                :checked="row.paid"
                :disabled="screen.facts.isSelf"
                @change="itemChanged($event, entry.id, row.item.id)"
              />
              <span class="item-check__title">
                <span class="item-check__name" :title="row.item.name">{{ row.item.name }}</span>
                <span v-if="row.weightG > 0" class="item-check__weight"> {{ row.weightG }} г </span>
              </span>
              <span class="item-check__prices">
                <span class="item-check__price">{{
                  byn(row.totalPriceBYN + row.deliveryShare)
                }}</span>
                <span v-if="row.deliveryShare > 0" class="item-check__without-delivery">
                  без доставки {{ byn(row.totalPriceBYN) }}
                </span>
              </span>
            </label>
          </div>
        </details>
      </section>
    </template>
    <div v-else class="empty">Посылок пока нет</div>
  </div>
</template>

<style scoped>
/* Customer account statement — quiet lines, no cards */
.page-customer-detail {
  gap: var(--space-1);
  padding-top: var(--space-1);
}
.customer-mark--avatar {
  inline-size: 40px;
  block-size: 40px;
  border-radius: var(--radius-avatar);
  background: var(--color-line);
  color: var(--color-ink-soft);
  font-size: 14px;
}
.detail-hero .customer-mark--avatar {
  inline-size: 48px;
  block-size: 48px;
  border-radius: var(--radius-xl);
  font-size: 17px;
}
.detail-hero.is-self .customer-mark--avatar {
  background: var(--color-accent-soft);
  color: var(--color-accent-strong);
}
.detail-hero__weight {
  color: var(--color-ink-soft);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.customer-summary {
  margin-top: var(--space-2-5);
}
.customer-summary__title {
  margin: var(--space-3-5) var(--space-0-5) 0;
  color: var(--color-muted);
  font-size: 12px;
  font-weight: 600;
}
.check-row--total.is-debt b {
  color: var(--color-negative);
}
.check-row--total.is-paid b {
  color: var(--color-positive);
}
.pay-row {
  border-bottom: 1px solid var(--color-line);
}
.pay-row .pay-summary {
  border-bottom: 0;
}
.pay-row--delivery {
  background: var(--color-canvas);
}
.pay-summary--delivery .pay-summary__label,
.pay-summary--delivery .pay-summary__amount {
  color: var(--color-ink-soft);
}
.pay-summary--delivery:has(input:checked) .pay-summary__label,
.pay-summary--delivery:has(input:checked) .pay-summary__amount {
  color: var(--color-positive);
}
.customer-note {
  margin: var(--space-1-5) var(--space-0-5) 0;
  color: var(--color-muted);
  font-size: 12px;
}
.customer-statement + .customer-statement {
  margin-top: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-line);
}
.parcel-line {
  padding-top: var(--space-3);
  padding-bottom: var(--space-1-5);
}
.parcel-line .btn-icon {
  align-self: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border-color: var(--color-accent-line);
  background: var(--color-accent-soft);
  color: var(--color-accent-strong);
}
.parcel-line .btn-icon:hover {
  background: var(--color-accent-line);
  box-shadow: none;
}
.customer-parcel-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1-5);
}
.customer-parcel-hint__text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* Goods rows on the statement are one ledger line each. The checkbox itself
   keeps the shared .pay-summary__input treatment. */
.item-check {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-2-5);
  min-height: 44px;
  padding: 7px var(--space-0-5);
  border-bottom: 1px solid var(--color-line);
  color: var(--color-ink);
  cursor: pointer;
  font-size: 13px;
}
.customer-items .item-check:last-child {
  border-bottom: 0;
}
.item-check:has(input:checked) {
  color: var(--color-positive);
}
.item-check__title {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}
.item-check__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.item-check__weight {
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}
.item-check__prices {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  line-height: 1.25;
}
.item-check__price {
  font-family: var(--font-mono);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
  white-space: nowrap;
}
.item-check__without-delivery {
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
