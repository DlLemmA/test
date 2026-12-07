<script setup lang="ts">
import { computed, onMounted, shallowRef } from "vue";
import { useRouter } from "vue-router";
import { parcelCommands } from "@/features/shared/wiring";
import { toastState, uiState } from "@/core/state";
import { getParcelStatements } from "@/features/statements/service";
import ConfirmDrawer from "@/features/shared/ui/ConfirmDrawer.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import RefreshBar from "@/features/shared/ui/RefreshBar.vue";
import { useAsyncView } from "@/features/shared/useAsyncView";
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

const asyncView = useAsyncView(
  async () => toParcelListRows(await getParcelStatements()),
  (error) => console.error(error),
);
const rows = computed<ParcelListRow[]>(() => asyncView.data.value ?? []);
const phase = asyncView.phase;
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

onMounted(() => void asyncView.refresh());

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
    .then(() => {
      if (uiState.currentParcelId === id) uiState.setCurrentParcelId(null);
      toastState.add({ message: "Посылка удалена", type: "success" });
      void asyncView.refresh();
    })
    .catch((error: unknown) => console.error(error));
}

async function confirmDelete(): Promise<void> {
  const id = deleteTarget.value;
  deleteTarget.value = null;
  if (id === null) return;
  try {
    await parcelCommands.deleteParcel(id);
    if (uiState.currentParcelId === id) uiState.setCurrentParcelId(null);
    toastState.add({ message: "Посылка удалена", type: "success" });
    void asyncView.refresh();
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
  <div class="page page-parcels">
    <RefreshBar v-if="asyncView.refreshing && phase === 'ready'" />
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
      @action="asyncView.refresh"
    />
    <template v-else>
      <search class="parcel-filters">
        <label class="visually-hidden" for="parcelSearch">Найти посылку</label>
        <input
          id="parcelSearch"
          v-model="query"
          class="parcel-filters__search"
          type="search"
          autocomplete="off"
          enterkeyhint="search"
          placeholder="Название, № или трек"
        />
        <div class="parcel-filters__chips" role="group" aria-label="Фильтр посылок">
          <button
            v-for="chip in PARCEL_FILTERS"
            :key="chip.id"
            type="button"
            class="parcel-chip"
            :class="{ 'is-active': filter === chip.id }"
            :data-filter="chip.id"
            :aria-pressed="filter === chip.id"
            @click="filter = chip.id"
          >
            {{ chip.label }}
          </button>
        </div>
      </search>

      <section v-if="visible.length" class="section parcel-index">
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

<style scoped>
/* The index owns the ledger container; parcel rows keep their global treatment
   because the same markup appears inside customer detail. */
.page-parcels {
  container: ledger / inline-size;
  padding: var(--space-1) 0 0;
}
.page-parcels .section.parcel-index {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
/* Search and filters stay under the masthead */
.parcel-filters {
  display: block;
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
  margin: var(--space-2) -1rem 0;
  padding: var(--space-2) var(--space-4) var(--space-2-5);
  background: var(--color-canvas);
  border-bottom: 1px solid var(--color-line);
}
.parcel-filters__search {
  inline-size: 100%;
  min-block-size: 48px;
  padding: var(--space-2-5) var(--space-3);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-md);
  background: var(--color-paper);
  color: var(--color-ink);
  font-size: 16px;
}
.parcel-filters__chips {
  display: flex;
  gap: var(--space-1-5);
  overflow-x: auto;
  margin-top: var(--space-2);
  padding-bottom: var(--space-0-5);
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.parcel-filters__chips::-webkit-scrollbar {
  display: none;
}
.parcel-chip {
  flex: none;
  min-block-size: 44px;
  padding: var(--space-2) var(--space-3-5);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sheet);
  background: var(--color-paper);
  color: var(--color-muted);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.parcel-chip.is-active {
  border-color: var(--color-accent);
  background: var(--color-accent-wash);
  color: var(--color-accent-strong);
}
</style>
