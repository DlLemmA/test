<script setup lang="ts">
import { computed, onMounted, shallowRef } from "vue";
import type { AsyncPhase } from "@/features/shared/types";
import { useRouter } from "vue-router";
import { useQueryCache } from "@pinia/colada";
import { parcelCommands } from "@/features/shared/wiring";
import { toastState } from "@/core/state";
import { useUiStore } from "@/core/stores/ui";
import { getParcelStatements } from "@/features/statements/service";
import ConfirmDrawer from "@/features/shared/ui/ConfirmDrawer.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import RefreshBar from "@/features/shared/ui/RefreshBar.vue";
import { useParcelListQuery } from "../useParcelListQuery";
import ParcelListItem from "./ParcelListItem.vue";
import { parcelListDeps } from "../ParcelListDeps";
import { confirmDeleteParcel } from "@/features/parcels/kernel/presentation/deleteParcelCopy";
import {
  filterParcelRows,
  PARCEL_FILTERS,
  toParcelListRows,
  type ParcelFilter,
  type ParcelListRow,
} from "../model/parcelListFilter";

const router = useRouter();
const parcelDeps = parcelListDeps();
const uiStore = useUiStore();
const queryCache = useQueryCache();

const { data, status, refresh } = useParcelListQuery();
const rows = computed<ParcelListRow[]>(() => data.value ?? []);
const phase = computed<AsyncPhase>(() =>
  status.value === "pending" ? "loading" : status.value === "error" ? "error" : "ready",
);
const refreshing = shallowRef(false);
const deleteTarget = shallowRef<number | null>(null);
const query = shallowRef("");
const filter = shallowRef<ParcelFilter>("all");

const ordered = computed(() =>
  // Sorts a copy so the source ref stays in insertion order.
  // oxlint-disable-next-line unicorn/no-array-sort
  [...rows.value].sort((a, b) => {
    const ad = a.parcel.shippedAt ? Date.parse(a.parcel.shippedAt) : 0;
    const bd = b.parcel.shippedAt ? Date.parse(b.parcel.shippedAt) : 0;
    return bd - ad;
  }),
);
const visible = computed(() => filterParcelRows(ordered.value, filter.value, query.value));
const deleteOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (open: boolean) => {
    if (!open) deleteTarget.value = null;
  },
});

onMounted(() => void refresh());

function addParcel(): void {
  // The batch wizard creates the parcel and its items in one write; creating an
  // empty draft first would leave an orphan when the batch is saved.
  void router.push({ name: "add" });
}

function resetFilters(): void {
  query.value = "";
  filter.value = "all";
}

async function exportFromMenu(id: number): Promise<void> {
  const row = rows.value.find((candidate) => candidate.parcel.id === id);
  if (row) await parcelDeps.exportParcel(row.parcel);
}

function retryDelete(id: number): void {
  void parcelCommands
    .deleteParcel(id)
    .then(async () => {
      if (uiStore.currentParcelId === id) uiStore.setCurrentParcelId(null);
      toastState.add({ message: "Посылка удалена", type: "success" });
      await queryCache.invalidateQueries({ key: ["parcels"] });
      await refresh();
    })
    .catch((error: unknown) => console.error(error));
}

async function confirmDelete(): Promise<void> {
  const id = deleteTarget.value;
  deleteTarget.value = null;
  if (id === null) return;
  try {
    await parcelCommands.deleteParcel(id);
    if (uiStore.currentParcelId === id) uiStore.setCurrentParcelId(null);
    toastState.add({ message: "Посылка удалена", type: "success" });
    await queryCache.invalidateQueries({ key: ["parcels"] });
    await refresh();
  } catch (error) {
    toastState.add({
      message: "Не удалось удалить посылку",
      type: "error",
      action: { label: "Повторить", onClick: () => retryDelete(id) },
    });
    console.error(error);
  }
}
</script>

<template>
  <div class="page page-parcels pt-1 [container-type:inline-size]">
    <RefreshBar v-if="refreshing && phase === 'ready'" />
    <header class="page-head">
      <h1>Посылки</h1>
      <p class="page-head__note">Сначала свежие — черновики в конце</p>
    </header>

    <ScreenState
      v-if="phase === 'loading'"
      kind="loading"
      skeleton="list"
      title="Загружаем посылки…"
    />
    <ScreenState
      v-else-if="phase === 'error'"
      kind="error"
      message="Не удалось загрузить посылки. Проверьте соединение и попробуйте ещё раз."
      action-label="Повторить"
      @action="refresh"
    />
    <template v-else>
      <search
        class="parcel-filters sticky top-0 z-[var(--z-sticky)] -mx-4 mt-2 block border-b border-line bg-canvas px-4 pb-2.5 pt-2"
      >
        <label class="visually-hidden" for="parcelSearch">Найти посылку</label>
        <input
          id="parcelSearch"
          v-model="query"
          class="parcel-filters__search min-h-12 w-full rounded-md border border-line-strong bg-paper px-3 py-2.5 text-base text-ink"
          type="search"
          autocomplete="off"
          enterkeyhint="search"
          placeholder="Название, № или трек"
        />
        <div
          class="parcel-filters__chips mt-2 flex gap-1.5 overflow-x-auto pb-0.5 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Фильтр посылок"
        >
          <button
            v-for="chip in PARCEL_FILTERS"
            :key="chip.id"
            type="button"
            class="parcel-chip min-h-11 flex-none whitespace-nowrap rounded-[var(--radius-sheet)] border border-line-strong bg-paper px-3.5 py-2 text-sm font-semibold text-muted"
            :class="{
              'is-active border-accent bg-accent-wash text-accent-strong': filter === chip.id,
            }"
            :data-filter="chip.id"
            :aria-pressed="filter === chip.id"
            @click="filter = chip.id"
          >
            {{ chip.label }}
          </button>
        </div>
      </search>

      <section
        v-if="visible.length"
        class="section parcel-index border-0 bg-transparent p-0 shadow-none"
      >
        <ParcelListItem
          v-for="row in visible"
          :key="row.parcel.id"
          :parcel="row.parcel"
          @export="exportFromMenu"
          @delete="deleteTarget = $event"
        />
      </section>
      <ScreenState
        v-else-if="rows.length"
        kind="empty"
        title="Ничего не найдено"
        message="Измените запрос или вернитесь ко всем посылкам."
        action-label="Сбросить фильтры"
        @action="resetFilters"
      />
      <ScreenState
        v-else
        kind="empty"
        title="Посылок пока нет"
        message="Добавьте первую посылку — товары и заказчиков внесёте следующим шагом."
        action-label="Добавить посылку"
        @action="addParcel"
      />
    </template>

    <ConfirmDrawer
      v-model:open="deleteOpen"
      :title="confirmDeleteParcel.title"
      :message="confirmDeleteParcel.message"
      :confirm-text="confirmDeleteParcel.confirmText"
      @confirm="confirmDelete"
    />
  </div>
</template>
