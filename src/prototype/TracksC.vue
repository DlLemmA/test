<script setup lang="ts">
import { computed, nextTick, reactive, ref } from "vue";
import { ChevronLeft, ClipboardPaste, Pencil, Search, X } from "@lucide/vue";
import BulkEditSheet from "./BulkEditSheet.vue";
import ConfirmSheet from "./ConfirmSheet.vue";
import { pieces, statusLabel, tracksCount } from "./data";
import { back, customerById, itemsOfParcel, parcelById, saveTracks, showToast } from "./store";

const props = defineProps<{ id: number }>();

const parcel = computed(() => parcelById(props.id));

const groups = computed(() =>
  itemsOfParcel(props.id).map((item) => ({
    itemId: item.id,
    name: item.name,
    customerId: item.customerId,
    customerName: customerById(item.customerId)?.name ?? "",
    quantity: item.quantity,
    units: Array.from({ length: item.quantity }, (_, index) => ({
      key: `${item.id}:${index}`,
      itemId: item.id,
      index,
    })),
  })),
);

const allUnits = computed(() => groups.value.flatMap((group) => group.units));
const total = computed(() => allUnits.value.length);

const values = reactive<Record<string, string>>({});
const initial = new Map<string, string>();
for (const item of itemsOfParcel(props.id)) {
  for (let index = 0; index < item.quantity; index++) {
    const key = `${item.id}:${index}`;
    const value = item.trackNumbers[index] ?? "";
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
  for (const group of groups.value) {
    const existing = map.get(group.customerId) ?? {
      id: group.customerId,
      name: group.customerName,
      count: 0,
    };
    existing.count += group.quantity;
    map.set(group.customerId, existing);
  }
  return [...map.values()];
});

const filteredGroups = computed(() => {
  const q = query.value.trim().toLowerCase();
  return groups.value.filter((group) => {
    if (customerFilter.value !== "all" && group.customerId !== customerFilter.value) return false;
    if (!q) return true;
    if (group.name.toLowerCase().includes(q) || group.customerName.toLowerCase().includes(q)) {
      return true;
    }
    return group.units.some((unit) => (values[unit.key] ?? "").toLowerCase().includes(q));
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

function applyBulk(lines: string[]): void {
  assignLines(lines);
  bulkOpen.value = false;
}

const filledCount = computed(
  () => allUnits.value.filter((unit) => (values[unit.key] ?? "").trim().length > 0).length,
);
const progress = computed(() =>
  total.value ? Math.round((filledCount.value / total.value) * 100) : 0,
);
const remaining = computed(() => Math.max(0, total.value - filledCount.value));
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

function demoTrack(index: number): string {
  return `TRK-${props.id}-${String(index + 1).padStart(2, "0")}`;
}

async function pasteFromClipboard(): Promise<void> {
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    text = "";
  }
  const pasted = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const source = pasted.length ? pasted : allUnits.value.map((_, index) => demoTrack(index));
  assignLines(source);
  if (!pasted.length) showToast("В буфере пусто — подставили пример для прототипа");
}

function requestBack(): void {
  if (dirty.value) leaveOpen.value = true;
  else back();
}

function discardAndLeave(): void {
  leaveOpen.value = false;
  back();
}

function submit(): void {
  let firstKey: string | null = null;
  let missing = 0;
  for (const unit of allUnits.value) {
    const empty = !(values[unit.key] ?? "").trim();
    errors[unit.key] = empty;
    if (empty) {
      missing += 1;
      firstKey = firstKey ?? unit.key;
    }
  }
  if (firstKey) {
    formError.value = `Заполните все трек-номера: осталось ${tracksCount(missing)}`;
    const key = firstKey;
    resetFilters();
    void nextTick(() => {
      document.getElementById(`tc-${key}`)?.focus();
    });
    return;
  }
  formError.value = "";
  saveTracks(
    props.id,
    allUnits.value.map((unit) => ({
      itemId: unit.itemId,
      index: unit.index,
      track: (values[unit.key] ?? "").trim().toUpperCase(),
    })),
  );
  back();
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
              {{ pieces(total) }}
            </span>
          </div>
          <h1 class="task-title mt-2">Трек-номера</h1>
          <p class="task-sub">
            Впишите трек-номер для каждой единицы товара. Если треки уже есть в буфере — вставьте
            списком.
          </p>
          <div
            class="progress-track"
            role="progressbar"
            aria-label="Заполнено трек-номеров"
            aria-valuemin="0"
            :aria-valuemax="total"
            :aria-valuenow="filledCount"
          >
            <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
          </div>
          <div class="progress-caption">
            <span>Заполнено {{ filledCount }} из {{ total }}</span>
            <span>{{ remaining === 0 ? "Готово" : `Осталось ${remaining}` }}</span>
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
              <span class="chip-count">{{ total }}</span>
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

        <div class="row gap-2 tc-toolbar">
          <button
            type="button"
            class="btn btn-tonal btn-sm btn-compact"
            @click="pasteFromClipboard"
          >
            <ClipboardPaste :size="18" :stroke-width="2" aria-hidden="true" />
            Вставить из буфера
          </button>
          <button type="button" class="text-btn" @click="bulkOpen = true">
            <Pencil :size="14" :stroke-width="2" aria-hidden="true" />
            Изменить списком
          </button>
        </div>

        <p v-if="formError" class="field-error mt-3" role="alert">{{ formError }}</p>

        <div v-if="!filteredGroups.length" class="empty-state">
          <span class="empty-icon" aria-hidden="true">
            <Search :size="24" :stroke-width="1.8" />
          </span>
          <p class="empty-title">Ничего не найдено</p>
          <p class="empty-text">Проверьте запрос или сбросьте фильтр заказчика.</p>
          <button type="button" class="btn btn-tonal" @click="resetFilters">Сбросить фильтр</button>
        </div>

        <div v-else class="stack gap-3 tc-cards">
          <section v-for="group in filteredGroups" :key="group.itemId" class="group tc-card">
            <div class="tc-card__head">
              <span class="tc-card__name">{{ group.name }}</span>
              <span class="tc-card__meta">{{ group.customerName }} · {{ group.quantity }} шт</span>
            </div>
            <div v-for="unit in group.units" :key="unit.key" class="tc-field">
              <label class="tc-label" :for="`tc-${unit.key}`">
                Трек-номер {{ unit.index + 1 }}
              </label>
              <input
                :id="`tc-${unit.key}`"
                v-model="values[unit.key]"
                class="track-input"
                :class="{ invalid: errors[unit.key] }"
                type="text"
                maxlength="64"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                :placeholder="`Например, ${demoTrack(unit.index)}`"
                :aria-invalid="errors[unit.key] ? 'true' : undefined"
                :aria-describedby="errors[unit.key] ? `tc-error-${unit.key}` : undefined"
                @input="onInput(unit.key)"
              />
              <p
                v-if="errors[unit.key]"
                :id="`tc-error-${unit.key}`"
                class="field-error"
                role="alert"
              >
                Укажите трек-номер
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>

    <footer class="task-footer">
      <button type="button" class="btn btn-primary" @click="submit">Сохранить треки</button>
    </footer>

    <BulkEditSheet :open="bulkOpen" :id="id" @close="bulkOpen = false" @apply="applyBulk" />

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
.tc-toolbar {
  margin-top: 0;
  margin-bottom: var(--sp-4);
  flex-wrap: wrap;
}
.tc-cards {
  margin-top: var(--sp-4);
}
.tc-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  border-bottom: 1px solid var(--sep);
}
.tc-card__name {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
  min-width: 0;
}
.tc-card__meta {
  flex: none;
  font-size: 13px;
  color: var(--text-2);
  white-space: nowrap;
}
.tc-field {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  padding: var(--sp-3) var(--sp-4);
}
.tc-field + .tc-field {
  border-top: 1px solid var(--sep);
}
.tc-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}
</style>
