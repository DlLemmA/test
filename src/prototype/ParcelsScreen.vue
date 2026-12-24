<script setup lang="ts">
import { computed, ref } from "vue";
import { ArrowRight, Ellipsis, Inbox, Plus, Search, X } from "@lucide/vue";
import RootTopbar from "./RootTopbar.vue";
import ParcelActionsSheet from "./ParcelActionsSheet.vue";
import { STATUS_FILTERS, parcelListDate, type Parcel, type StatusFilter } from "./data";
import {
  db,
  filterParcels,
  markReceived,
  openAdd,
  parcelDebt,
  parcelListHint,
  parcelNextStep,
  push,
  requestShipment,
} from "./store";

type View = "queue" | StatusFilter;

const query = ref("");
const view = ref<View>("queue");
const actionsOpen = ref(false);
const actionsParcelId = ref<number | null>(null);

function hasDebt(parcel: Parcel): boolean {
  return parcel.status === "done" && parcelDebt(parcel.id) > 0;
}

function isQueueParcel(parcel: Parcel): boolean {
  return parcelNextStep(parcel.id).action !== "none" || hasDebt(parcel);
}

const activeParcels = computed(() =>
  filterParcels("all", "").filter((parcel) => isQueueParcel(parcel)),
);

const counts = computed<Record<View, number>>(() => {
  const map: Record<View, number> = {
    queue: activeParcels.value.length,
    all: db.parcels.length,
    draft: 0,
    requested: 0,
    shipped: 0,
    received: 0,
    done: 0,
  };
  for (const parcel of db.parcels) map[parcel.status] += 1;
  return map;
});

const visibleParcels = computed<Parcel[]>(() => {
  if (view.value === "queue") {
    return filterParcels("all", query.value).filter((parcel) => isQueueParcel(parcel));
  }
  return filterParcels(view.value, query.value);
});

const searchActive = computed(() => query.value.trim().length > 0);

function openParcel(parcel: Parcel): void {
  push({ kind: "parcel", id: parcel.id });
}

function openActions(parcelId: number): void {
  actionsParcelId.value = parcelId;
  actionsOpen.value = true;
}

function onOpenFromSheet(): void {
  if (actionsParcelId.value != null) push({ kind: "parcel", id: actionsParcelId.value });
}

function resetFilters(): void {
  query.value = "";
  view.value = "queue";
}

function actionLabel(parcel: Parcel): string {
  if (hasDebt(parcel)) return "К оплате";
  switch (parcelNextStep(parcel.id).action) {
    case "tracks":
      return "Заполнить треки";
    case "ship":
      return "Отправить";
    case "waybill":
      return "Указать доставку";
    case "receive":
      return "Отметить получение";
    case "process":
      return "Обработать";
    default:
      return "";
  }
}

function runNext(parcel: Parcel): void {
  const action = parcelNextStep(parcel.id).action;
  if (action === "none" && hasDebt(parcel)) push({ kind: "parcel", id: parcel.id });
  else if (action === "tracks") push({ kind: "tracks", id: parcel.id });
  else if (action === "process") push({ kind: "process", id: parcel.id });
  else if (action === "waybill") push({ kind: "parcel", id: parcel.id });
  else if (action === "ship") requestShipment(parcel.id);
  else if (action === "receive") markReceived(parcel.id);
}
</script>

<template>
  <div class="screen queue-screen">
    <RootTopbar />
    <div class="scroll-area">
      <div class="large-head">
        <h1 class="large-title">Посылки</h1>
      </div>

      <div role="search" class="list-controls">
        <div class="search-box">
          <Search :size="18" :stroke-width="2" aria-hidden="true" />
          <input
            v-model="query"
            type="search"
            placeholder="Название, № или трек"
            aria-label="Поиск по посылкам"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
          />
          <button
            v-if="query"
            type="button"
            class="search-clear"
            aria-label="Очистить поиск"
            @click="query = ''"
          >
            <X :size="16" :stroke-width="2.5" />
          </button>
        </div>
        <div class="chips-row" role="group" aria-label="Фильтр по статусу">
          <button
            type="button"
            class="chip c-chip"
            :class="{ active: view === 'queue' }"
            :aria-pressed="view === 'queue'"
            @click="view = 'queue'"
          >
            Очередь
            <span class="chip-count">{{ counts.queue }}</span>
          </button>
          <button
            v-for="chip in STATUS_FILTERS"
            :key="chip.id"
            type="button"
            class="chip c-chip"
            :class="{ active: view === chip.id }"
            :aria-pressed="view === chip.id"
            @click="view = chip.id"
          >
            {{ chip.label }}
            <span class="chip-count">{{ counts[chip.id] }}</span>
          </button>
        </div>
      </div>

      <div class="page-gutter with-tabbar">
        <template v-if="db.parcels.length">
          <template v-if="view === 'queue'">
            <div v-if="visibleParcels.length" class="q-list">
              <article v-for="parcel in visibleParcels" :key="parcel.id" class="q-card">
                <div class="q-head">
                  <button type="button" class="p-open q-open" @click="openParcel(parcel)">
                    <span
                      class="date-block"
                      :class="{ dim: !parcelListDate(parcel).shipped }"
                      :title="parcelListDate(parcel).title"
                    >
                      <span class="date-day">{{ parcelListDate(parcel).day }}</span>
                      <span class="date-month">{{ parcelListDate(parcel).month }}</span>
                    </span>
                    <span class="p-body">
                      <span class="row-title">Посылка №{{ parcel.id }}</span>
                      <span class="row-sub">{{ parcelListHint(parcel.id) }}</span>
                    </span>
                  </button>
                  <div class="p-actions">
                    <button
                      type="button"
                      class="row-menu"
                      :aria-label="`Действия с посылкой №${parcel.id}`"
                      aria-haspopup="dialog"
                      @click="openActions(parcel.id)"
                    >
                      <Ellipsis :size="20" :stroke-width="2" />
                    </button>
                  </div>
                </div>
                <div class="q-action">
                  <button type="button" class="text-btn q-btn" @click="runNext(parcel)">
                    {{ actionLabel(parcel) }}
                    <ArrowRight :size="16" :stroke-width="2.2" aria-hidden="true" />
                  </button>
                </div>
              </article>
            </div>
            <div v-else-if="searchActive" class="empty-state">
              <span class="empty-icon" aria-hidden="true">
                <Search :size="24" :stroke-width="1.8" />
              </span>
              <p class="empty-title">Ничего не найдено</p>
              <p class="empty-text">Проверьте запрос или выберите другой фильтр.</p>
              <button type="button" class="btn btn-tonal" @click="resetFilters">
                Сбросить фильтры
              </button>
            </div>
            <div v-else class="q-empty">
              <p class="q-empty__title">Активных задач нет</p>
              <p class="caption">Всё разобрано — можно создать новую партию.</p>
            </div>
          </template>

          <template v-else>
            <p class="section-label mt-4">
              {{ STATUS_FILTERS.find((item) => item.id === view)?.label ?? "Все" }} ·
              {{ visibleParcels.length }}
            </p>
            <div
              v-if="visibleParcels.length"
              class="p-list p-list--card"
              role="list"
              aria-label="Посылки"
            >
              <div v-for="parcel in visibleParcels" :key="parcel.id" class="p-row" role="listitem">
                <button type="button" class="p-open" @click="openParcel(parcel)">
                  <span
                    class="date-block"
                    :class="{ dim: !parcelListDate(parcel).shipped }"
                    :title="parcelListDate(parcel).title"
                  >
                    <span class="date-day">{{ parcelListDate(parcel).day }}</span>
                    <span class="date-month">{{ parcelListDate(parcel).month }}</span>
                  </span>
                  <span class="p-body">
                    <span class="row-title">Посылка №{{ parcel.id }}</span>
                    <span class="row-sub">{{ parcelListHint(parcel.id) }}</span>
                  </span>
                </button>
                <div class="p-actions">
                  <button
                    type="button"
                    class="row-arrow"
                    :aria-label="`Открыть посылку №${parcel.id}`"
                    @click="openParcel(parcel)"
                  >
                    <ArrowRight :size="18" :stroke-width="2.2" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="row-menu"
                    :aria-label="`Действия с посылкой №${parcel.id}`"
                    aria-haspopup="dialog"
                    @click="openActions(parcel.id)"
                  >
                    <Ellipsis :size="20" :stroke-width="2" />
                  </button>
                </div>
              </div>
            </div>
            <div v-else class="empty-state">
              <span class="empty-icon" aria-hidden="true">
                <Search :size="24" :stroke-width="1.8" />
              </span>
              <p class="empty-title">
                {{ searchActive ? "Ничего не найдено" : "Здесь пока пусто" }}
              </p>
              <p class="empty-text">
                {{
                  searchActive
                    ? "Проверьте запрос или выберите другой фильтр."
                    : "В этом статусе посылок нет."
                }}
              </p>
              <button type="button" class="btn btn-tonal" @click="resetFilters">
                Сбросить фильтры
              </button>
            </div>
          </template>
        </template>

        <div v-else class="empty-state">
          <span class="empty-icon" aria-hidden="true">
            <Inbox :size="24" :stroke-width="1.8" />
          </span>
          <p class="empty-title">Посылок пока нет</p>
          <p class="empty-text">
            Создайте первую партию — мастер проведёт через три шага и сохранит товары.
          </p>
          <button type="button" class="btn btn-primary" @click="openAdd">
            <Plus :size="20" :stroke-width="2" aria-hidden="true" />
            Создать партию
          </button>
        </div>
      </div>
    </div>

    <ParcelActionsSheet
      :open="actionsOpen"
      :parcel-id="actionsParcelId"
      context="list"
      @close="actionsOpen = false"
      @open-parcel="onOpenFromSheet"
    />
  </div>
</template>

<style scoped>
.c-chip.active {
  background: var(--fill-2);
  color: var(--text);
}
.q-list {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  margin-top: var(--sp-4);
}
.q-card {
  background: var(--surface);
  border-radius: 16px;
  overflow: hidden;
}
.q-head {
  display: flex;
  align-items: stretch;
  padding: 0 var(--sp-3) 0 var(--sp-4);
}
.q-open {
  padding: 12px 4px 12px 0;
}
.q-action {
  display: flex;
  justify-content: flex-end;
  padding: 4px var(--sp-2) 6px;
  border-top: 1px solid var(--sep);
}
.q-btn {
  color: var(--text);
}
.q-btn svg {
  color: var(--text-2);
}
.q-empty {
  padding: var(--sp-4) 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.q-empty__title {
  font-size: 17px;
  font-weight: 600;
}
</style>
