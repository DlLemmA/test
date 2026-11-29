<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ConfirmDrawer from "@/features/shared/ui/ConfirmDrawer.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import { parcelDetailDeps } from "../ParcelDetailDeps";
import { useParcelDetail } from "../useParcelDetail";
import ParcelComment from "./ParcelComment.vue";
import ParcelItems from "./items/ParcelItems.vue";
import ParcelTimeline from "./ParcelTimeline.vue";
import ParcelTrackCopy from "./tracks/ParcelTrackCopy.vue";
import ParcelItemWizard from "./ParcelItemWizard.vue";
import ParcelShipForm from "./ParcelShipForm.vue";
import ParcelEditForm from "./ParcelEditForm.vue";
import ParcelMoveForm from "./ParcelMoveForm.vue";

const route = useRoute();
const router = useRouter();
const parcelId = Number(route.params.parcelId);

// The view knows facts and actions; adapters stay behind parcelDetailDeps.
const { phase, refreshing, feedback, ui, facts, exportBusy, exportLabel, exportError, actions } =
  useParcelDetail(
    parcelId,
    parcelDetailDeps(() => void router.push({ name: "parcels" })),
  );

onMounted(() => void actions.refresh());

// Only DOM focus stays in the view: the controller decides *what* failed.
const actionErrorEl = useTemplateRef<HTMLDivElement>("actionErrorEl");
watch(feedback, (value) => {
  if (value.message) void nextTick(() => actionErrorEl.value?.focus());
});

const exportErrorEl = useTemplateRef<HTMLParagraphElement>("exportErrorEl");
watch(exportError, (message) => {
  if (message) void nextTick(() => exportErrorEl.value?.focus());
});
</script>

<template>
  <div class="page page-parcel-detail">
    <div
      v-if="refreshing && phase === 'ready'"
      class="detail-refresh-bar"
      role="progressbar"
      aria-label="Обновление данных"
    />
    <ScreenState
      v-if="phase === 'loading'"
      kind="loading"
      skeleton="detail"
      title="Загружаем посылку…"
    />
    <ScreenState
      v-else-if="phase === 'error'"
      kind="error"
      message="Не удалось загрузить посылку. Проверьте соединение и попробуйте ещё раз."
      action-label="Повторить"
      @action="actions.refresh"
    />
    <template v-else-if="facts">
      <div class="detail-topbar">
        <RouterLink class="text-btn" id="backToParcels" :to="{ name: 'parcels' }">
          <AppIcon name="chevronLeft" /> Все посылки
        </RouterLink>
        <div class="detail-topbar__actions">
          <ParcelTrackCopy :track-numbers="facts.trackNumbers" />
          <button type="button" class="text-btn" id="editParcel" @click="ui.editOpen = true">
            <AppIcon name="pencil" /> Изменить
          </button>
        </div>
      </div>

      <section class="detail-hero" :data-status="facts.parcel.status">
        <div class="detail-hero__date" :title="facts.date.title">
          <b>{{ facts.date.day }}</b>
          <span>{{ facts.date.month }}</span>
        </div>
        <div class="detail-hero__body min-w-0">
          <div class="detail-hero__title-row">
            <h1>{{ facts.parcel.name || `Посылка №${facts.parcel.id}` }}</h1>
          </div>
          <p class="detail-hero__next">{{ facts.nextStep }}</p>
        </div>
      </section>

      <ParcelTimeline :parcel="facts.parcel" />

      <div
        v-if="feedback.message"
        ref="actionErrorEl"
        class="inline-error"
        role="alert"
        tabindex="-1"
      >
        <span>{{ feedback.message }}</span>
        <button v-if="feedback.retry" type="button" class="text-btn" @click="actions.retryFeedback">
          Повторить
        </button>
      </div>

      <div class="parcel-calc" aria-label="Расчёт по посылке">
        <div class="parcel-calc__primary">
          <div
            class="parcel-calc__item parcel-calc__item--headline"
            :class="{ 'is-warn': facts.calculation.remaining.warn }"
          >
            <span class="parcel-calc__label">{{ facts.calculation.remaining.label }}</span>
            <b>{{ facts.calculation.remaining.value }}</b>
          </div>
        </div>
        <dl class="parcel-calc__meta">
          <div
            v-for="bullet in facts.calculation.meta"
            :key="bullet.label"
            class="parcel-calc__item"
          >
            <dt class="parcel-calc__label">{{ bullet.label }}</dt>
            <dd><b>{{ bullet.value }}</b></dd>
          </div>
        </dl>
      </div>

      <div class="detail-action">
        <template v-if="facts.parcel.status === 'draft'">
          <button
            type="button"
            class="btn-primary btn-action"
            id="shipParcel"
            @click="actions.openShip"
          >
            <AppIcon name="package" /> Отправить
          </button>
          <RouterLink
            class="text-btn"
            id="openBatchForm"
            :to="{ name: 'add', params: { parcelId: String(facts.parcel.id) } }"
          >
            <AppIcon name="plus" /> Партия товаров
          </RouterLink>
        </template>
        <button
          v-else-if="facts.parcel.status === 'shipped'"
          type="button"
          class="btn-primary btn-action"
          id="receiveParcel"
          @click="actions.receive"
        >
          <AppIcon name="scan" /> Получить посылку
        </button>
        <template v-else-if="facts.parcel.status === 'received'">
          <button
            type="button"
            class="btn-primary btn-action"
            id="markAsDone"
            @click="actions.markDone"
          >
            <AppIcon name="checkCircle" /> Завершить
          </button>
          <button type="button" class="text-btn" id="rescanParcel" @click="actions.rescan">
            <AppIcon name="scan" /> Сканировать ещё
          </button>
          <p v-if="facts.finishHint" class="detail-action__hint">
            {{ facts.finishHint }}
          </p>
          <p v-if="facts.unpaidItemsHint" class="detail-action__hint">
            {{ facts.unpaidItemsHint }}
          </p>
        </template>
        <button
          v-else
          type="button"
          class="text-btn"
          id="exportParcel"
          :disabled="exportBusy"
          @click="actions.exportStatement"
        >
          <AppIcon name="sheet" /> {{ exportLabel }}
        </button>
        <p v-if="exportError" ref="exportErrorEl" class="field-error" role="alert" tabindex="-1">
          {{ exportError }}
        </p>
      </div>

      <ParcelComment :parcel-id="facts.parcel.id" :comment="facts.parcel.comment" />

      <ParcelItems
        :items="facts.items"
        :customers="facts.customers"
        :parcel="facts.parcel"
        :balances="facts.balances"
        :delivery-by-item="facts.deliveryByItem"
        :settlement="facts.settlement"
        @add-item="actions.openWizard(null, 'main')"
        @edit-item="actions.openWizard"
        @move-item="actions.openMove"
        @delete-item="actions.openDelete"
        @toggle-goods="(customerId, checked) => actions.toggleGoods(customerId, checked)"
        @toggle-shipping="actions.toggleShipping"
        @toggle-item-payment="actions.toggleItemPayment"
        @toggle-tracks-complete="actions.toggleTracksComplete"
        @toggle-lost="actions.toggleLost"
      />

      <ParcelShipForm
        v-model:open="ui.shipOpen"
        :parcel="facts.parcel"
        @shipped="actions.refresh"
      />
      <ParcelEditForm v-model:open="ui.editOpen" :parcel="facts.parcel" @saved="actions.refresh" />
      <ParcelMoveForm
        v-model:open="ui.moveOpen"
        :item-id="ui.moveItemId"
        @moved="actions.refresh"
      />
      <ParcelItemWizard
        v-model:open="ui.wizardOpen"
        :item-id="ui.wizardItemId"
        :parcel-id="facts.parcel.id"
        :parcel-status="facts.parcel.status"
        :initial-step="ui.wizardStep"
        @saved="actions.refresh"
      />
      <ConfirmDrawer
        :open="ui.deleteTarget !== null"
        title="Удалить товар"
        message="Товар будет удалён. Это действие нельзя отменить."
        confirm-text="Удалить"
        @update:open="actions.closeDelete"
        @confirm="actions.confirmDelete"
      />
    </template>
  </div>
</template>

<style scoped>
/* Parcel detail — a waybill on the desk, not a dashboard */
.page-parcel-detail {
  container: ledger / inline-size;
  gap: 4px;
  padding-top: 4px;
}
/* Refetch progress is an overlay: it must not add height or move the scroller. */
.detail-refresh-bar {
  position: fixed;
  z-index: 40;
  inset-block-start: 0;
  inset-inline: 0;
  block-size: 2px;
  overflow: hidden;
  background: var(--color-accent-line);
  pointer-events: none;
}
.detail-refresh-bar::after {
  content: "";
  position: absolute;
  inset-block: 0;
  inline-size: 35%;
  background: var(--color-accent);
  animation: detail-refresh-sweep 900ms ease-in-out infinite;
}
@keyframes detail-refresh-sweep {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(300%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .detail-refresh-bar::after {
    inline-size: 100%;
    animation: none;
    opacity: 0.5;
  }
}
.detail-topbar__actions {
  display: flex;
  align-items: center;
  gap: 4px;
}
/* The copy button is the root of a multi-root child component, so it carries
   no scope attribute; :deep keeps both topbar buttons on the same rhythm. */
.detail-topbar__actions :deep(.text-btn) {
  min-inline-size: 44px;
  justify-content: center;
}
.detail-hero__date {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding-inline-end: 12px;
  border-inline-end: 1px solid var(--color-line);
  line-height: 1;
}
.detail-hero__date b {
  color: var(--color-ink);
  font-family: var(--font-mono);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.06em;
}
.detail-hero__date span {
  margin-top: 3px;
  color: var(--color-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.detail-hero[data-status="draft"] .detail-hero__date b {
  color: var(--color-muted);
}
.detail-action {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 12px 0;
  border-bottom: 1px solid var(--color-line);
}
.detail-action__hint {
  flex-basis: 100%;
  margin: -2px 0 0;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.4;
}
.btn-action {
  min-block-size: 44px;
  padding-inline: 16px;
  border-radius: 10px;
  font-size: 14px;
}

/* Parcel calculation — one ledger rule under the stamp, not a second card */
.parcel-calc {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 16px;
  padding: 10px 0;
  border-bottom: 1px solid var(--color-line);
}
.parcel-calc__primary {
  display: flex;
  align-items: baseline;
}
.parcel-calc__item {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.parcel-calc__item--headline {
  display: inline-flex;
  flex-direction: row;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  white-space: nowrap;
}
.parcel-calc__item--headline b {
  font-family: var(--font-mono);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.04em;
}
.parcel-calc__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px 16px;
  margin: 0;
}
.parcel-calc__meta dd {
  margin: 0;
}
.parcel-calc__label {
  color: var(--color-muted);
}
.parcel-calc__item b {
  color: var(--color-ink-soft);
  font-weight: 650;
}
.parcel-calc__item--headline.is-warn b {
  color: var(--color-warning);
}

/* These overrides must stay after the base rules: scoped selectors carry the
   same attribute specificity here, so source order preserves the reflow. */
@media (max-width: 360px) {
  .detail-hero__date b {
    font-size: 25px;
  }
}
@container ledger (max-width: 430px) {
  .detail-hero__date b {
    font-size: 25px;
  }
  .parcel-calc,
  .parcel-calc__meta {
    justify-content: flex-start;
  }
}
</style>
