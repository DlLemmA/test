<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { t } from "@/core/utils";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import RefreshBar from "@/features/shared/ui/RefreshBar.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import CustomerFilterChip from "@/features/customers/ui/CustomerFilterChip.vue";
import { ITEM_FORMS, unitLabel } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { parcelTracksDeps } from "../ParcelTracksDeps";
import { useParcelTracks } from "../useParcelTracks";
import TrackTagsInput from "./TrackTagsInput.vue";

const route = useRoute();
const parcelId = Number(route.params.parcelId);

const {
  phase,
  refreshing,
  screen,
  query,
  unconfirmedOnly,
  customerFilter,
  customerOptions,
  errors,
  refresh,
  clearError,
  markDuplicate,
  setTracks,
  toggleComplete,
} = useParcelTracks(parcelId, parcelTracksDeps);

onMounted(() => void refresh());

const parcelName = computed(() => screen.value.parcel?.name || `Посылка №${parcelId}`);
const visibleCount = computed(() => t(ITEM_FORMS, screen.value.queue.result.visible));
</script>

<template>
  <div class="page page-parcel-tracks">
    <RefreshBar v-if="refreshing && phase === 'ready'" />
    <ScreenState
      v-if="phase === 'loading'"
      kind="loading"
      skeleton="list"
      title="Загружаем треки…"
    />
    <ScreenState
      v-else-if="phase === 'error' || !screen.parcel"
      kind="error"
      message="Не удалось загрузить треки. Проверьте соединение и попробуйте ещё раз."
      action-label="Повторить"
      @action="refresh()"
    />
    <template v-else>
      <div class="tracks-topbar">
        <RouterLink
          id="backToParcel"
          class="text-btn"
          :to="{ name: 'parcel', params: { parcelId: String(parcelId) } }"
        >
          <AppIcon name="chevronLeft" /> К посылке
        </RouterLink>
        <p class="tracks-topbar__parcel min-w-0">
          <b class="tracks-topbar__name">{{ parcelName }}</b>
          <span class="tracks-topbar__count">{{ visibleCount }}</span>
        </p>
      </div>

      <header class="tracks-head">
        <h1>Треки</h1>
      </header>

      <div class="tracks-tools">
        <label class="sr-only" for="tracksSearch">Поиск по товарам, заказчикам и трекам</label>
        <input
          id="tracksSearch"
          v-model="query"
          class="search-field"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          placeholder="Товар, заказчик или трек"
        />
        <div class="tracks-filter-row">
          <button
            type="button"
            class="filter-chip"
            data-unconfirmed-filter
            :aria-pressed="unconfirmedOnly"
            @click="unconfirmedOnly = !unconfirmedOnly"
          >
            <span>Не подтверждено</span>
            <b>{{ screen.queue.counts.unconfirmed }}</b>
          </button>
          <CustomerFilterChip v-model="customerFilter" :customers="customerOptions" />
        </div>
      </div>

      <p v-if="screen.queue.rows.length === 0" id="tracksEmpty" class="empty">
        {{
          query || customerFilter !== null
            ? "Ничего не найдено. Измените запрос или фильтр."
            : unconfirmedOnly
              ? "Все товары подтверждены. Нажмите «Не подтверждено», чтобы увидеть весь список."
              : "В этой посылке пока нет товаров."
        }}
      </p>

      <div
        v-for="row in screen.queue.rows"
        :key="row.item.id"
        class="track-row"
        :data-confirmed="String(row.confirmed)"
        :data-item="row.item.id"
      >
        <div class="track-row__head">
          <b :title="row.item.name">{{ row.item.name }}</b>
          <span class="track-row__meta">
            {{ row.customerName }} · {{ row.item.quantity }} {{ unitLabel(row.item.unit) }}
          </span>
        </div>

        <TrackTagsInput
          :item-id="row.item.id"
          :item-name="row.item.name"
          :tracks="row.item.trackNumbers"
          :editable="row.action === 'input'"
          :disabled="screen.saving"
          :error="errors[row.item.id]"
          @commit="(next) => void setTracks(row.item.id, next)"
          @duplicate="markDuplicate(row.item.id)"
          @clear-error="clearError(row.item.id)"
        />

        <p
          v-if="errors[row.item.id]"
          :id="`trackError-${row.item.id}`"
          class="field-error"
          role="alert"
          :data-error="row.item.id"
        >
          {{ errors[row.item.id] }}
        </p>

        <label v-if="row.showConfirm" class="pay-summary track-confirm">
          <input
            type="checkbox"
            class="pay-summary__input"
            :name="`tracksComplete-${row.item.id}`"
            :data-toggle-tracks="row.item.id"
            :checked="row.item.tracksCompleted"
            :disabled="screen.saving"
            @change="toggleComplete(row.item.id)"
          />
          <span class="pay-summary__body">
            <span class="pay-summary__label">Треки заполнены</span>
          </span>
        </label>
      </div>
    </template>
  </div>
</template>

<style scoped>
.page-parcel-tracks {
  gap: var(--space-2);
}
.tracks-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-block-size: 44px;
}
.tracks-topbar__parcel {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2);
  margin: 0;
  color: var(--color-muted);
  font-size: var(--text-xs);
}
.tracks-topbar__name {
  color: var(--color-ink-soft);
  font-size: var(--text-sm);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tracks-topbar__count {
  flex: none;
  font-variant-numeric: tabular-nums;
}
.tracks-head h1 {
  margin: 0;
  font-size: var(--text-xl);
  font-weight: 700;
  letter-spacing: var(--tracking-tighter);
}
.tracks-tools {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-2);
}
.tracks-filter-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-inline-size: 0;
}
.track-row {
  padding: var(--space-2-5) 0;
  border-bottom: 1px solid var(--color-line);
}
.track-row__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-2);
}
.track-row__head b {
  font-size: var(--text-sm);
  font-weight: 650;
  overflow-wrap: anywhere;
}
.track-row__meta {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--text-xs);
}
.track-confirm {
  margin-top: var(--space-1);
  padding-block: 0;
}
</style>
