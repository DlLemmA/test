<script setup lang="ts">
import { computed, nextTick, reactive, ref } from "vue";
import { ChevronLeft, ClipboardPaste, Pencil, Search, X } from "@lucide/vue";
import BulkEditSheet from "./BulkEditSheet.vue";
import ConfirmSheet from "./ConfirmSheet.vue";
import { pieces, statusLabel, tracksCount } from "./data";
import { back, customerById, itemsOfParcel, parcelById, saveTracks, showToast } from "./store";

const props = defineProps<{ id: number }>();

type UnitRows = {
  itemId: number;
  itemName: string;
  customerId: number;
  customerName: string;
  quantity: number;
  priceCNY: number;
  units: Array<{ key: string; index: number }>;
};

const parcel = computed(() => parcelById(props.id));

const rows = computed<UnitRows[]>(() =>
  itemsOfParcel(props.id).map((item) => ({
    itemId: item.id,
    itemName: item.name,
    customerId: item.customerId,
    customerName: customerById(item.customerId)?.name ?? "",
    quantity: item.quantity,
    priceCNY: item.priceCNY,
    units: Array.from({ length: item.quantity }, (_, index) => ({
      key: `${item.id}:${index}`,
      index,
    })),
  })),
);

const allUnits = computed(() => rows.value.flatMap((row) => row.units));

const values = reactive<Record<string, string>>({});
const initial = new Map<string, string>();
for (const item of itemsOfParcel(props.id)) {
  for (let i = 0; i < item.quantity; i++) {
    const key = `${item.id}:${i}`;
    const value = item.trackNumbers[i] ?? "";
    values[key] = value;
    initial.set(key, value);
  }
}

const errors = reactive<Record<string, boolean>>({});
const formError = ref("");
const leaveOpen = ref(false);
const bulkOpen = ref(false);
const query = ref("");
const customerFilter = ref<number | "all">("all");

const customerChips = computed(() => {
  const map = new Map<number, { id: number; name: string; count: number }>();
  for (const row of rows.value) {
    const existing = map.get(row.customerId) ?? {
      id: row.customerId,
      name: row.customerName,
      count: 0,
    };
    existing.count += row.quantity;
    map.set(row.customerId, existing);
  }
  return [...map.values()];
});

const filteredRows = computed(() => {
  const q = query.value.trim().toLowerCase();
  return rows.value.filter((row) => {
    if (customerFilter.value !== "all" && row.customerId !== customerFilter.value) return false;
    if (!q) return true;
    if (row.itemName.toLowerCase().includes(q) || row.customerName.toLowerCase().includes(q)) {
      return true;
    }
    return row.units.some((unit) => (values[unit.key] ?? "").toLowerCase().includes(q));
  });
});

function resetFilters(): void {
  query.value = "";
  customerFilter.value = "all";
}

function assignLines(lines: string[]): void {
  allUnits.value.forEach((unit, index) => {
    values[unit.key] = lines[index] ?? "";
    errors[unit.key] = false;
  });
  formError.value = "";
}

const filledCount = computed(
  () => allUnits.value.filter((unit) => (values[unit.key] ?? "").trim().length > 0).length,
);
const totalCount = computed(() => allUnits.value.length);
const progress = computed(() =>
  totalCount.value ? Math.round((filledCount.value / totalCount.value) * 100) : 0,
);

const dirty = computed(() =>
  allUnits.value.some((unit) => {
    const current = (values[unit.key] ?? "").trim();
    const before = (initial.get(unit.key) ?? "").trim();
    return current !== before;
  }),
);

function onInput(key: string): void {
  if (errors[key]) errors[key] = false;
  formError.value = "";
}

async function pasteFromClipboard(): Promise<void> {
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    text = "";
  }
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const source = lines.length
    ? lines
    : Array.from(
        { length: totalCount.value },
        (_, index) => `TRK-${props.id}-${String(index + 1).padStart(2, "0")}`,
      );
  assignLines(source);
  if (!lines.length) {
    showToast("В буфере пусто — подставили пример для прототипа");
  }
}

async function submit(): Promise<void> {
  let firstInvalid: string | null = null;
  for (const unit of allUnits.value) {
    const empty = !(values[unit.key] ?? "").trim();
    errors[unit.key] = empty;
    if (empty && !firstInvalid) firstInvalid = unit.key;
  }
  if (firstInvalid) {
    const missing = allUnits.value.filter((u) => errors[u.key]).length;
    formError.value = `Заполните все трек-номера: осталось ${tracksCount(missing)}`;
    resetFilters();
    await nextTick();
    document.getElementById(`track-${firstInvalid}`)?.focus();
    return;
  }
  formError.value = "";
  saveTracks(
    props.id,
    allUnits.value.map((unit) => {
      const parsed = unit.key.split(":");
      return {
        itemId: Number(parsed[0]),
        index: Number(parsed[1]),
        track: values[unit.key] ?? "",
      };
    }),
  );
  back();
}

function requestBack(): void {
  if (dirty.value) {
    leaveOpen.value = true;
  } else {
    back();
  }
}

function discardAndLeave(): void {
  leaveOpen.value = false;
  back();
}

function trackCountLabel(): string {
  return `${filledCount.value} из ${totalCount.value}`;
}

function applyBulk(lines: string[]): void {
  assignLines(lines);
  bulkOpen.value = false;
}
</script>

<template>
  <div class="screen">
    <header class="nav-bar">
      <button type="button" class="nav-back" @click="requestBack">
        <ChevronLeft :size="22" :stroke-width="2.2" aria-hidden="true" />
        <span>К посылке</span>
      </button>
      <span class="nav-title">Посылка</span>
      <div class="nav-trailing" />
    </header>

    <div class="scroll-area">
      <div class="page-gutter with-footer">
        <div class="task-header">
          <div class="status-line">
            <span class="status-dot" aria-hidden="true"></span>
            <span>
              Посылка №{{ id }} · {{ parcel ? statusLabel(parcel.status) : "" }} ·
              {{ pieces(totalCount) }}
            </span>
          </div>
          <h1 class="task-title mt-2">Трек-номера</h1>
          <p class="task-sub">
            Впишите трек-номер для каждой единицы товара. Можно вставить список из буфера —
            строки разложатся по порядку.
          </p>
          <div
            class="progress-track"
            role="progressbar"
            aria-label="Заполнено трек-номеров"
            aria-valuemin="0"
            :aria-valuemax="totalCount"
            :aria-valuenow="filledCount"
          >
            <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
          </div>
          <div class="progress-caption">
            <span>Заполнено {{ trackCountLabel() }}</span>
            <span>{{
              filledCount === totalCount ? "Готово" : `Осталось ${totalCount - filledCount}`
            }}</span>
          </div>
        </div>

        <div class="list-controls track-controls">
          <div class="search-box">
            <Search :size="18" :stroke-width="2" aria-hidden="true" />
            <input
              v-model="query"
              type="search"
              placeholder="Товар, заказчик или трек"
              aria-label="Поиск по товарам и трекам"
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
          <div class="chips-row" role="group" aria-label="Фильтр по заказчику">
            <button
              type="button"
              class="chip"
              :class="{ active: customerFilter === 'all' }"
              :aria-pressed="customerFilter === 'all'"
              @click="customerFilter = 'all'"
            >
              Все
              <span class="chip-count">{{ totalCount }}</span>
            </button>
            <button
              v-for="customer in customerChips"
              :key="customer.id"
              type="button"
              class="chip"
              :class="{ active: customerFilter === customer.id }"
              :aria-pressed="customerFilter === customer.id"
              @click="customerFilter = customer.id"
            >
              {{ customer.name }}
              <span class="chip-count">{{ customer.count }}</span>
            </button>
          </div>
        </div>

        <div class="row gap-2 track-toolbar">
          <button type="button" class="btn btn-tonal btn-sm" @click="pasteFromClipboard">
            <ClipboardPaste :size="18" :stroke-width="2" aria-hidden="true" />
            Вставить из буфера
          </button>
          <button type="button" class="text-btn" @click="bulkOpen = true">
            <Pencil :size="14" :stroke-width="2" aria-hidden="true" />
            Изменить списком
          </button>
        </div>

        <p v-if="formError" class="field-error mt-3" role="alert">{{ formError }}</p>

        <div v-if="!filteredRows.length" class="empty-state">
          <span class="empty-icon" aria-hidden="true">
            <Search :size="24" :stroke-width="1.8" />
          </span>
          <p class="empty-title">Ничего не найдено</p>
          <p class="empty-text">Проверьте запрос или сбросьте фильтр заказчика.</p>
          <button type="button" class="btn btn-tonal" @click="resetFilters">Сбросить фильтр</button>
        </div>

        <div v-for="row in filteredRows" :key="row.itemId" class="group track-group">
          <div class="group-caption track-caption">
            <span>{{ row.itemName }}</span>
            <span class="muted"> · {{ row.customerName }} · {{ row.quantity }} шт</span>
          </div>
          <div v-for="unit in row.units" :key="unit.key" class="track-field-row">
            <span class="unit-badge" aria-hidden="true">{{ unit.index + 1 }}</span>
            <div class="stack gap-1" style="flex: 1; min-width: 0">
              <label class="sr-only" :for="`track-${unit.key}`">
                Трек-номер {{ unit.index + 1 }}: {{ row.itemName }}
              </label>
              <input
                :id="`track-${unit.key}`"
                v-model="values[unit.key]"
                type="text"
                class="track-input"
                :class="{ invalid: errors[unit.key] }"
                :placeholder="`Трек-номер ${unit.index + 1}`"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                :aria-invalid="errors[unit.key] || undefined"
                @input="onInput(unit.key)"
              />
              <p v-if="errors[unit.key]" class="field-error">Укажите трек-номер</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <footer class="task-footer">
      <button type="button" class="btn btn-primary" @click="submit">Сохранить треки</button>
    </footer>

    <BulkEditSheet
      :open="bulkOpen"
      :id="id"
      @close="bulkOpen = false"
      @apply="applyBulk"
    />

    <ConfirmSheet
      :open="leaveOpen"
      title="Закрыть без сохранения?"
      message="Введённые трек-номера не сохранятся."
      confirm-label="Закрыть"
      cancel-label="Продолжить"
      destructive
      @confirm="discardAndLeave"
      @cancel="leaveOpen = false"
    />
  </div>
</template>

<style scoped>
.track-controls {
  margin: 0 calc(var(--sp-4) * -1) var(--sp-4);
}
.track-toolbar {
  flex-wrap: wrap;
  margin-top: 0;
  margin-bottom: var(--sp-4);
}
.track-group {
  margin-top: 0;
}
.track-group + .track-group {
  margin-top: var(--sp-3);
}
.track-caption {
  border-bottom: 1px solid var(--sep);
  padding-bottom: var(--sp-3);
}
.track-field-row {
  border-top: 0;
}
.track-field-row + .track-field-row {
  border-top: 1px solid var(--sep);
}
</style>
