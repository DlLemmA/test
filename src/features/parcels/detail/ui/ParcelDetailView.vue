<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ConfirmDrawer from "@/features/shared/ui/ConfirmDrawer.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import RefreshBar from "@/features/shared/ui/RefreshBar.vue";
import { parcelDetailDeps } from "../ParcelDetailDeps";
import { useParcelDetail } from "../useParcelDetail";
import ParcelAttachments from "./ParcelAttachments.vue";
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

// The view renders one screen and calls named methods; orchestration stays behind it.
const {
  phase,
  refreshing,
  screen,
  refresh,
  retryFeedback,
  openShip,
  openTracks,
  openEdit,
  receive,
  markDone,
  rescan,
  exportStatement,
  openWizard,
  openMove,
  openDelete,
  toggleGoods,
  toggleShipping,
  toggleItemPayment,
  closeDelete,
  confirmDelete,
  saveParcel,
  saveImagePath,
  saveComment,
  shipParcel,
  moveItem,
  saveItem,
} = useParcelDetail(
  parcelId,
  parcelDetailDeps(
    () => void router.push({ name: "parcels" }),
    (id) => void router.push({ name: "process", params: { parcelId: String(id) } }),
    (id) => void router.push({ name: "tracks", params: { parcelId: String(id) } }),
  ),
);

onMounted(() => void refresh());

// Only DOM focus stays in the view: the controller decides *what* failed.
const actionErrorEl = useTemplateRef<HTMLDivElement>("actionErrorEl");
watch(
  () => screen.feedback,
  (value) => {
    if (value.message) void nextTick(() => actionErrorEl.value?.focus());
  },
);

const exportErrorEl = useTemplateRef<HTMLParagraphElement>("exportErrorEl");
watch(
  () => screen.export.error,
  (message) => {
    if (message) void nextTick(() => exportErrorEl.value?.focus());
  },
);
</script>

<template>
  <div class="page page-parcel-detail">
    <RefreshBar v-if="refreshing && phase === 'ready'" />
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
      @action="refresh()"
    />
    <template v-else-if="screen.facts">
      <div class="detail-topbar">
        <RouterLink class="text-btn" id="backToParcels" :to="{ name: 'parcels' }">
          <AppIcon name="chevronLeft" /> Все посылки
        </RouterLink>
        <div class="detail-topbar__actions">
          <ParcelTrackCopy :track-numbers="screen.facts.trackNumbers" />
          <button type="button" class="text-btn" id="editParcel" @click="openEdit()">
            <AppIcon name="pencil" /> Изменить
          </button>
        </div>
      </div>

      <section class="detail-hero" :data-status="screen.facts.parcel.status">
        <div class="detail-hero__date" :title="screen.facts.date.title">
          <b>{{ screen.facts.date.day }}</b>
          <span>{{ screen.facts.date.month }}</span>
        </div>
        <div class="detail-hero__body min-w-0">
          <div class="detail-hero__title-row">
            <h1>{{ screen.facts.parcel.name || `Посылка №${screen.facts.parcel.id}` }}</h1>
          </div>
          <p class="detail-hero__next">{{ screen.facts.nextStep }}</p>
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

      <div class="parcel-calc" aria-label="Расчёт по посылке">
        <div class="parcel-calc__primary">
          <div
            class="parcel-calc__item parcel-calc__item--headline"
            :class="{ 'is-warn': screen.facts.calculation.remaining.warn }"
          >
            <span class="parcel-calc__label">{{ screen.facts.calculation.remaining.label }}</span>
            <b>{{ screen.facts.calculation.remaining.value }}</b>
          </div>
        </div>
        <dl class="parcel-calc__meta">
          <div
            v-for="bullet in screen.facts.calculation.meta"
            :key="bullet.label"
            class="parcel-calc__item"
          >
            <dt class="parcel-calc__label">{{ bullet.label }}</dt>
            <dd><b>{{ bullet.value }}</b></dd>
          </div>
        </dl>
      </div>

      <div class="detail-action">
        <template v-if="screen.facts.parcel.status === 'draft'">
          <button
            v-if="screen.facts.readiness.ship.ok"
            type="button"
            class="btn-primary btn-action"
            id="shipParcel"
            @click="openShip()"
          >
            <AppIcon name="package" /> Отправить
          </button>
          <button
            v-else
            type="button"
            class="btn-primary btn-action"
            id="fillTracks"
            @click="openTracks()"
          >
            <AppIcon name="package" /> Заполнить треки
          </button>
          <button
            v-if="screen.facts.readiness.ship.ok"
            type="button"
            class="text-btn"
            id="openTracks"
            @click="openTracks()"
          >
            <AppIcon name="package" /> Треки
          </button>
          <RouterLink
            class="text-btn"
            id="openBatchForm"
            :to="{ name: 'add', params: { parcelId: String(screen.facts.parcel.id) } }"
          >
            <AppIcon name="plus" /> Партия товаров
          </RouterLink>
          <p v-if="!screen.facts.readiness.ship.ok" class="detail-action__hint">
            {{ screen.facts.tracksRemainingText }}
          </p>
        </template>
        <template v-else-if="screen.facts.parcel.status === 'shipped'">
          <button
            type="button"
            class="btn-primary btn-action"
            id="receiveParcel"
            @click="receive()"
          >
            <AppIcon name="scan" /> Получить посылку
          </button>
          <button type="button" class="text-btn" id="openTracks" @click="openTracks()">
            <AppIcon name="package" /> Треки
          </button>
        </template>
        <template v-else-if="screen.facts.parcel.status === 'received'">
          <button type="button" class="btn-primary btn-action" id="markAsDone" @click="markDone()">
            <AppIcon name="checkCircle" /> Завершить
          </button>
          <button type="button" class="text-btn" id="rescanParcel" @click="rescan()">
            <AppIcon name="scan" /> Сканировать ещё
          </button>
          <p v-if="screen.facts.finishHint" class="detail-action__hint">
            {{ screen.facts.finishHint }}
          </p>
          <p v-if="screen.facts.unpaidItemsHint" class="detail-action__hint">
            {{ screen.facts.unpaidItemsHint }}
          </p>
        </template>
        <button
          v-else
          type="button"
          class="text-btn"
          id="exportParcel"
          :disabled="screen.export.busy"
          @click="exportStatement()"
        >
          <AppIcon name="sheet" /> {{ screen.export.label }}
        </button>
        <p
          v-if="screen.export.error"
          ref="exportErrorEl"
          class="field-error"
          role="alert"
          tabindex="-1"
        >
          {{ screen.export.error }}
        </p>
      </div>

      <ParcelComment :comment="screen.comment" :save-comment="saveComment" />

      <ParcelAttachments
        :parcel-id="screen.facts.parcel.id"
        :order-image-path="screen.facts.parcel.imagePath"
        :waybill-image-path="screen.facts.parcel.waybillImagePath"
        :save-image-path="saveImagePath"
      />

      <ParcelItems
        :items="screen.facts.items"
        :customers="screen.facts.customers"
        :parcel="screen.facts.parcel"
        :payment="screen.facts.payment"
        :unconfirmed-item-ids="screen.facts.unconfirmedItemIds"
        :missing-weight-item-ids="screen.facts.missingWeightItemIds"
        @add-item="openWizard(null, 'main')"
        @edit-item="(itemId, step) => openWizard(itemId, step)"
        @move-item="(itemId) => openMove(itemId)"
        @delete-item="(itemId) => openDelete(itemId)"
        @toggle-goods="(customerId, checked) => toggleGoods(customerId, checked)"
        @toggle-shipping="(customerId) => toggleShipping(customerId)"
        @toggle-item-payment="(itemId) => toggleItemPayment(itemId)"
      />

      <ParcelTimeline :parcel="screen.facts.parcel" />

      <ParcelShipForm
        v-model:open="screen.drawer.shipOpen"
        :parcel="screen.facts.parcel"
        :save="shipParcel"
      />
      <ParcelEditForm
        v-model:open="screen.drawer.editOpen"
        :parcel="screen.facts.parcel"
        :save="saveParcel"
      />
      <ParcelMoveForm
        v-model:open="screen.drawer.moveOpen"
        :item-id="screen.drawer.moveItemId"
        :targets="screen.drawer.moveTargets"
        :save="moveItem"
      />
      <ParcelItemWizard
        v-model:open="screen.drawer.wizardOpen"
        :item-id="screen.drawer.wizardItemId"
        :parcel-status="screen.facts.parcel.status"
        :initial-step="screen.drawer.wizardStep"
        :loading="screen.drawer.wizardLoading"
        :item="screen.drawer.wizardItem"
        :customers="screen.drawer.wizardCustomers"
        :save="saveItem"
      />
      <ConfirmDrawer
        :open="screen.drawer.deleteTarget !== null"
        title="Удалить товар"
        message="Товар будет удалён. Это действие нельзя отменить."
        confirm-text="Удалить"
        @update:open="closeDelete()"
        @confirm="confirmDelete()"
      />
    </template>
  </div>
</template>

<style scoped>
/* Parcel detail — a waybill on the desk, not a dashboard */
.page-parcel-detail {
  container: ledger / inline-size;
  gap: var(--space-1);
  padding-top: var(--space-1);
}
.detail-topbar__actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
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
  padding-inline-end: var(--space-3);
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
  font-size: var(--text-xs);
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
  gap: var(--space-2);
  flex-wrap: wrap;
  padding: var(--space-3) 0;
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
  padding-inline: var(--space-4);
  border-radius: var(--radius-md);
  font-size: 14px;
}

/* Parcel calculation — one ledger rule under the stamp, not a second card */
.parcel-calc {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-1-5) var(--space-4);
  padding: var(--space-2-5) 0;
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
  gap: var(--space-2);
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
  gap: var(--space-1) var(--space-4);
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
