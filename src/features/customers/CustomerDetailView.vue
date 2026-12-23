<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { byn, t } from "@/core/utils";
import ScreenNavBar from "@/app/ScreenNavBar.vue";
import {
  ITEM_FORMS,
  PARCEL_IN_FORMS,
} from "@/features/parcels/kernel/presentation/ParcelPresentation";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import RefreshBar from "@/features/shared/ui/RefreshBar.vue";
import CustomerMark from "@/features/customers/kernel/presentation/CustomerMark.vue";
import ParcelReceipt from "./ui/ParcelReceipt.vue";
import { customerDetailDeps } from "./CustomerDetailDeps";
import { useCustomerDetail } from "./useCustomerDetail";

const route = useRoute();
const router = useRouter();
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
  rollbackOnFailure(toggleGoods(parcelId, (event.target as HTMLInputElement).checked), event);
}

function shippingChanged(event: Event, parcelId: number): void {
  rollbackOnFailure(toggleShipping(parcelId, (event.target as HTMLInputElement).checked), event);
}

function itemChanged(event: Event, parcelId: number, itemId: number): void {
  rollbackOnFailure(
    toggleItemPayment(parcelId, itemId, (event.target as HTMLInputElement).checked),
    event,
  );
}
</script>

<template>
  <RefreshBar v-if="refreshing && phase === 'ready'" />
  <div class="page page-customer-detail">
    <ScreenNavBar
      title="Заказчик"
      back-label="Заказчики"
      :back-to="{ name: 'people' }"
      back-id="backToCustomers"
    />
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

    <template v-else-if="screen.facts">
      <section class="detail-hero" :class="{ 'is-auto-paid': screen.facts.autoPaid }">
        <CustomerMark :customer="screen.facts.customer" variant="avatar" />
        <div class="detail-hero__body min-w-0">
          <div class="detail-hero__title-row">
            <h1>{{ screen.facts.label }}</h1>
            <span v-if="screen.facts.autoPaid" class="auto-paid-badge">Автооплата</span>
          </div>
          <p class="detail-hero__next">
            {{ screen.facts.autoPaid ? "Профиль" : "Заказчик" }}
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
        <button
          v-if="screen.feedback.retry"
          type="button"
          class="text-btn"
          @click="retryFeedback()"
        >
          Повторить
        </button>
      </div>

      <p class="customer-summary__title">Баланс заказчика</p>
      <div class="check-list customer-summary">
        <div class="check-row">
          <span>Оплачено</span><b>{{ byn(screen.facts.balance.paid) }}</b>
        </div>
        <div
          class="check-row check-row--total"
          :class="screen.facts.balance.remaining > 0 ? 'is-debt' : 'is-paid'"
        >
          <span>{{
            screen.facts.balance.remaining > 0
              ? screen.facts.autoPaid
                ? "Остаток"
                : "Долг"
              : "Всё оплачено"
          }}</span>
          <b>{{ byn(Math.abs(screen.facts.balance.remaining)) }}</b>
        </div>
      </div>
      <p v-if="screen.facts.autoPaid" class="customer-note">
        Автооплата — долг по покупкам не считается, показываем только потраченное
      </p>

      <div v-if="screen.facts.parcelsCount" class="customer-receipts">
        <ParcelReceipt
          v-for="entry in screen.facts.entries"
          :key="entry.id"
          :entry="entry"
          @toggle-goods="(parcelId, event) => goodsChanged(event, parcelId)"
          @toggle-shipping="(parcelId, event) => shippingChanged(event, parcelId)"
          @toggle-item-payment="(parcelId, itemId, event) => itemChanged(event, parcelId, itemId)"
        />
      </div>
      <div v-else class="empty">Посылок пока нет</div>
    </template>
  </div>
</template>

<style scoped>
/* Customer account statement — quiet lines, no cards */
.page-customer-detail {
  gap: var(--space-1);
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
.detail-hero.is-auto-paid .customer-mark--avatar {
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
.customer-note {
  margin: var(--space-1-5) var(--space-0-5) 0;
  color: var(--color-muted);
  font-size: 12px;
}
.auto-paid-badge {
  padding: 2px var(--space-1-5);
  border: 1px solid var(--color-accent-line);
  border-radius: var(--radius-pill);
  background: var(--color-accent-wash);
  color: var(--color-accent-strong);
  font-size: var(--text-xs);
  font-weight: 650;
  white-space: nowrap;
}
.customer-receipts {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  margin-top: var(--space-1);
}
</style>
