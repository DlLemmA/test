<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronLeft, ClipboardPaste, Search, X } from "@lucide/vue";
import ConfirmSheet from "./ConfirmSheet.vue";
import { pieces, statusLabel, tracksCount } from "./data";
import { back, customerById, itemsOfParcel, parcelById, saveTracks, showToast } from "./store";

const props = defineProps<{ id: number }>();

const parcel = computed(() => parcelById(props.id));

const units = computed(() => {
  const result: Array<{
    key: string;
    itemId: number;
    index: number;
    itemName: string;
    customerId: number;
    customerName: string;
    unitPos: number;
    qty: number;
    existing: string;
  }> = [];
  for (const item of itemsOfParcel(props.id)) {
    for (let index = 0; index < item.quantity; index++) {
      result.push({
        key: `${item.id}:${index}`,
        itemId: item.id,
        index,
        itemName: item.name,
        customerId: item.customerId,
        customerName: customerById(item.customerId)?.name ?? "",
        unitPos: index + 1,
        qty: item.quantity,
        existing: item.trackNumbers[index] ?? "",
      });
    }
  }
  return result;
});

function normalized(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

const initialNormalized = normalized(units.value.map((unit) => unit.existing).join("\n"));
const initialText = initialNormalized.join("\n");

const bulkText = ref(initialText);
const error = ref("");
const leaveOpen = ref(false);
const textareaEl = ref<HTMLTextAreaElement | null>(null);

const lines = computed(() => normalized(bulkText.value));
const total = computed(() => units.value.length);
const preview = computed(() =>
  units.value.map((unit, index) => ({
    ...unit,
    number: index + 1,
    track: lines.value[index] ?? "",
  })),
);
const query = ref("");
const customerFilter = ref<number | "all">("all");
const customerChips = computed(() => {
  const map = new Map<number, { id: number; name: string; count: number }>();
  for (const unit of units.value) {
    const existing = map.get(unit.customerId) ?? {
      id: unit.customerId,
      name: unit.customerName,
      count: 0,
    };
    existing.count += 1;
    map.set(unit.customerId, existing);
  }
  return [...map.values()];
});
const filteredPreview = computed(() => {
  const q = query.value.trim().toLowerCase();
  return preview.value.filter((unit) => {
    if (customerFilter.value !== "all" && unit.customerId !== customerFilter.value) return false;
    if (!q) return true;
    return (
      unit.itemName.toLowerCase().includes(q) ||
      unit.customerName.toLowerCase().includes(q) ||
      unit.track.toLowerCase().includes(q)
    );
  });
});
function resetFilters(): void {
  query.value = "";
  customerFilter.value = "all";
}
const filledCount = computed(() => Math.min(lines.value.length, total.value));
const lineCount = computed(() => lines.value.length);
const progress = computed(() =>
  total.value ? Math.round((filledCount.value / total.value) * 100) : 0,
);
const overflowCount = computed(() => Math.max(0, lineCount.value - total.value));
const missingCount = computed(() => Math.max(0, total.value - lineCount.value));
const dirty = computed(
  () => normalized(bulkText.value).join("\n") !== initialNormalized.join("\n"),
);

function requestBack(): void {
  if (dirty.value) leaveOpen.value = true;
  else back();
}

function discardAndLeave(): void {
  leaveOpen.value = false;
  back();
}

async function pasteFromClipboard(): Promise<void> {
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    text = "";
  }
  const pasted = normalized(text);
  if (pasted.length) {
    bulkText.value = pasted.join("\n");
    error.value = "";
    return;
  }
  const demo = Array.from(
    { length: total.value },
    (_, index) => `TRK-${props.id}-${String(index + 1).padStart(2, "0")}`,
  );
  bulkText.value = demo.join("\n");
  error.value = "";
  showToast("В буфере пусто — подставили пример для прототипа");
}

function submit(): void {
  if (lineCount.value === 0) {
    error.value = `Вставьте ${tracksCount(total.value)} — по одному в строке`;
    textareaEl.value?.focus();
    return;
  }
  if (lineCount.value < total.value) {
    error.value = `Не хватает треков: вставлено ${lineCount.value} из ${total.value}. Нужно по одному на каждую единицу товара.`;
    textareaEl.value?.focus();
    return;
  }
  if (lineCount.value > total.value) {
    error.value = `Лишние строки: ${overflowCount.value}. Нужно ровно ${tracksCount(total.value)} — по одному на единицу товара.`;
    textareaEl.value?.focus();
    return;
  }
  error.value = "";
  saveTracks(
    props.id,
    units.value.map((unit, index) => ({
      itemId: unit.itemId,
      index: unit.index,
      track: lines.value[index] ?? "",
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
          <h1 class="task-title mt-2">Треки списком</h1>
          <p class="task-sub">
            Вставьте все трек-номера сразу — по одному в строке. Порядок строк совпадает с порядком
            товаров и их штук.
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
            <span>Строк {{ lineCount }} из {{ total }}</span>
            <span v-if="overflowCount > 0" class="tb-over">Лишние {{ overflowCount }}</span>
            <span v-else-if="missingCount > 0">Осталось {{ missingCount }}</span>
            <span v-else>Готово</span>
          </div>
        </div>

        <div class="group">
          <div class="tb-pad stack gap-3">
            <div class="field">
              <label class="field-label" for="bulkTracks">Трек-номера</label>
              <textarea
                id="bulkTracks"
                ref="textareaEl"
                v-model="bulkText"
                class="textarea tb-textarea"
                :class="{ invalid: error }"
                rows="5"
                placeholder="TRK-104-01&#10;TRK-104-02&#10;TRK-104-03"
                :aria-invalid="error ? 'true' : undefined"
                spellcheck="false"
                autocapitalize="characters"
                autocomplete="off"
                @input="error = ''"
              ></textarea>
              <p v-if="error" class="field-error" role="alert">{{ error }}</p>
              <p v-else class="field-hint">
                Одна строка — один трек. Пробелы по краям не считаются.
              </p>
            </div>
            <div class="row gap-2 wrap">
              <button
                type="button"
                class="btn btn-tonal btn-sm btn-compact"
                @click="pasteFromClipboard"
              >
                <ClipboardPaste :size="18" :stroke-width="2" aria-hidden="true" />
                Вставить из буфера
              </button>
              <button v-if="bulkText" type="button" class="text-btn muted" @click="bulkText = ''">
                <X :size="16" :stroke-width="2" aria-hidden="true" />
                Очистить
              </button>
            </div>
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

        <section class="section tb-preview" aria-labelledby="tb-preview-label">
          <h2 id="tb-preview-label" class="section-label">Раскладка по товарам</h2>
          <div v-if="filteredPreview.length" class="group">
            <div v-for="unit in filteredPreview" :key="unit.key" class="tb-unit">
              <span class="unit-badge" aria-hidden="true">{{ unit.number }}</span>
              <div class="tb-unit__body">
                <div class="tb-unit__name">{{ unit.itemName }}</div>
                <div class="caption">{{ unit.customerName }} · {{ unit.qty }} шт</div>
              </div>
              <span class="tb-unit__track mono" :class="{ empty: !unit.track }">
                {{ unit.track || "—" }}
              </span>
            </div>
          </div>
          <div v-else class="empty-state">
            <span class="empty-icon" aria-hidden="true">
              <Search :size="24" :stroke-width="1.8" />
            </span>
            <p class="empty-title">Ничего не найдено</p>
            <p class="empty-text">Проверьте запрос или сбросьте фильтр заказчика.</p>
            <button type="button" class="btn btn-tonal" @click="resetFilters">
              Сбросить фильтр
            </button>
          </div>
        </section>
      </div>
    </div>

    <footer class="task-footer">
      <button type="button" class="btn btn-primary" @click="submit">Сохранить треки</button>
    </footer>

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
  margin: var(--sp-4) calc(var(--sp-4) * -1) var(--sp-4);
}
.tb-preview {
  margin-top: 0;
}
.tb-pad {
  padding: var(--sp-4);
}
.tb-textarea {
  min-height: 150px;
  font-family: var(--mono);
  font-size: 16px;
  line-height: 1.5;
  letter-spacing: 0.01em;
  text-transform: uppercase;
}
.tb-textarea::placeholder {
  font-family: var(--font);
  text-transform: none;
  letter-spacing: 0;
  color: var(--text-3);
  opacity: 1;
}
.tb-over {
  color: var(--warn);
  font-weight: 600;
}
.tb-unit {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  min-height: 56px;
  padding: var(--sp-2) var(--sp-4);
}
.tb-unit + .tb-unit {
  border-top: 1px solid var(--sep);
}
.tb-unit__body {
  flex: 1;
  min-width: 0;
}
.tb-unit__name {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
}
.tb-unit__track {
  flex: 0 1 auto;
  max-width: 130px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 4px 8px;
  border-radius: 8px;
  background: var(--fill);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}
.tb-unit__track.empty {
  background: transparent;
  color: var(--text-3);
  padding-inline: 0;
}
.wrap {
  flex-wrap: wrap;
}
</style>
