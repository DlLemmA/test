<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { CheckCircle2, ChevronLeft } from "@lucide/vue";
import { statusLabel } from "./data";
import { customerById, itemsOfParcel, back, parcelById, saveWeight } from "./store";

const props = defineProps<{ id: number }>();

type Unit = {
  key: string;
  itemId: number;
  index: number;
  track: string;
  name: string;
  customerName: string;
  quantity: number;
  weight: number | undefined;
};

const parcel = computed(() => parcelById(props.id));

const units = computed<Unit[]>(() =>
  itemsOfParcel(props.id).flatMap((item) =>
    Array.from({ length: item.quantity }, (_, index) => ({
      key: `${item.id}:${index}`,
      itemId: item.id,
      index,
      track: item.trackNumbers[index] ?? "",
      name: item.name,
      customerName: customerById(item.customerId)?.name ?? "",
      quantity: item.quantity,
      weight: item.weightsG[index],
    })),
  ),
);

const done = computed(
  () => units.value.length > 0 && units.value.every((unit) => unit.weight !== undefined),
);
const currentIndex = computed(() => units.value.findIndex((unit) => unit.weight === undefined));
const current = computed(() => units.value[currentIndex.value] ?? null);
const processedCount = computed(
  () => units.value.filter((unit) => unit.weight !== undefined).length,
);
const progress = computed(() =>
  units.value.length ? Math.round((processedCount.value / units.value.length) * 100) : 0,
);

const weightInput = ref("");
const error = ref("");
const inputEl = ref<HTMLInputElement | null>(null);
const scrollEl = ref<HTMLElement | null>(null);

function focusInput(): void {
  if (done.value) return;
  weightInput.value = "";
  error.value = "";
  void nextTick(() => {
    inputEl.value?.focus();
  });
}

watch(
  () => current.value?.key,
  (key, oldKey) => {
    if (key && key !== oldKey) {
      focusInput();
      scrollEl.value?.scrollTo({ top: 0, behavior: "smooth" });
    }
  },
);

onMounted(() => {
  if (!done.value) focusInput();
});

function onWeightInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  weightInput.value = target.value.replace(/\D/g, "").slice(0, 6);
  target.value = weightInput.value;
  if (error.value) error.value = "";
}

function save(skip = false): void {
  const unit = current.value;
  if (!unit) return;
  if (skip) {
    saveWeight(props.id, unit.itemId, unit.index, 0);
    return;
  }
  const value = Number(weightInput.value);
  if (!weightInput.value || !Number.isFinite(value) || value <= 0) {
    error.value = "Введите вес в граммах — или пропустите трек";
    inputEl.value?.focus();
    return;
  }
  saveWeight(props.id, unit.itemId, unit.index, value);
}

const summary = computed(() => {
  const map = new Map<number, { name: string; quantity: number; weights: number[] }>();
  for (const item of itemsOfParcel(props.id)) {
    map.set(item.id, {
      name: item.name,
      quantity: item.quantity,
      weights: item.weightsG.slice(0, item.quantity),
    });
  }
  return [...map.values()];
});

function unitPositionLabel(unit: Unit): string {
  if (unit.quantity <= 1) return "Трек";
  return `Трек · ${unit.index + 1} из ${unit.quantity}`;
}

function summaryWeight(weights: number[]): string {
  const total = weights.reduce((sum, w) => sum + w, 0);
  const parts = weights.length > 1 ? weights.join(" + ") : String(total);
  return weights.length > 1 ? `${parts} = ${total} г` : `${total} г`;
}

const inputMode = "numeric" as const;
</script>

<template>
  <div class="screen">
    <header class="nav-bar">
      <button type="button" class="nav-back" @click="back">
        <ChevronLeft :size="22" :stroke-width="2.2" aria-hidden="true" />
        <span>К посылке</span>
      </button>
      <span class="nav-title">Посылка</span>
      <div class="nav-trailing" />
    </header>

    <div v-if="done" class="scroll-area">
      <div class="page-gutter with-footer">
        <div class="done-hero">
          <span class="done-icon" aria-hidden="true">
            <CheckCircle2 :size="34" :stroke-width="2" />
          </span>
          <h1 class="done-title">Посылка обработана</h1>
          <p class="done-text">
            Веса сохранены. Доставка распределилась между заказчиками в посылке №{{ id }}.
          </p>
        </div>

        <section class="section">
          <h2 class="section-label">Итоги взвешивания</h2>
          <div class="group">
            <div v-for="row in summary" :key="row.name" class="item-row">
              <div class="item-top">
                <span class="item-name">{{ row.name }}</span>
                <span class="item-amount">{{ summaryWeight(row.weights) }}</span>
              </div>
              <div class="item-meta">{{ row.quantity }} шт</div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <div v-else-if="current" ref="scrollEl" class="scroll-area">
      <div class="page-gutter with-footer">
        <div class="task-header">
          <div class="status-line">
            <span class="status-dot warn" aria-hidden="true"></span>
            <span>
              Посылка №{{ id }} · {{ parcel ? statusLabel(parcel.status) : "" }} ·
              {{ parcel?.weightG ? `вес ${parcel.weightG} г` : "взвешивание" }}
            </span>
          </div>
          <h1 class="task-title mt-2">Взвешивание</h1>
          <p class="task-sub">
            Внесите вес каждого трека. Он сохраняется сразу — можно закрыть экран и вернуться
            позже.
          </p>
          <div
            class="progress-track"
            role="progressbar"
            aria-label="Взвешено треков"
            aria-valuemin="0"
            :aria-valuemax="units.length"
            :aria-valuenow="processedCount"
          >
            <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
          </div>
          <div class="progress-caption">
            <span>Взвешено {{ processedCount }} из {{ units.length }}</span>
            <span>Осталось {{ units.length - processedCount }}</span>
          </div>
        </div>

        <section class="section section-tight" aria-label="Текущий трек">
          <div class="group">
            <div class="ticket">
              <div class="stack gap-1">
                <span class="caption">{{ unitPositionLabel(current) }}</span>
                <span class="ticket-code">{{ current.track || "Без трека" }}</span>
              </div>
              <div class="stack gap-1">
                <span class="ticket-name">{{ current.name }}</span>
                <div class="ticket-meta">
                  <span>{{ current.customerName }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ current.quantity }} шт</span>
                </div>
              </div>
              <div class="stack gap-2">
                <label class="field-label" for="weightInput">Вес этого трека</label>
                <div class="weight-field" :class="{ invalid: error }">
                  <input
                    id="weightInput"
                    ref="inputEl"
                    :value="weightInput"
                    type="text"
                    :inputmode="inputMode"
                    autocomplete="off"
                    placeholder="0"
                    aria-label="Вес этого трека в граммах"
                    :aria-invalid="error ? 'true' : undefined"
                    aria-describedby="weightHint"
                    @input="onWeightInput"
                    @keydown.enter.prevent="save(false)"
                  />
                  <span class="weight-unit" aria-hidden="true">г</span>
                </div>
                <p v-if="error" class="field-error" role="alert">{{ error }}</p>
                <p v-else id="weightHint" class="field-hint">Цифры в граммах. Например, 410.</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <div v-else class="scroll-area">
      <div class="empty-state">
        <p class="empty-title">Нет треков для взвешивания</p>
        <p class="empty-text">В этой посылке нет товаров с трек-номерами.</p>
        <button type="button" class="btn btn-tonal" @click="back">К посылке</button>
      </div>
    </div>

    <footer class="task-footer">
      <template v-if="done">
        <button type="button" class="btn btn-primary" @click="back">К посылке</button>
      </template>
      <template v-else-if="current">
        <button type="button" class="btn btn-neutral btn-sm btn-skip" @click="save(true)">
          Пропустить (0 г)
        </button>
        <button type="button" class="btn btn-primary" @click="save(false)">
          {{ currentIndex === units.length - 1 ? "Завершить" : "Сохранить" }}
        </button>
      </template>
    </footer>
  </div>
</template>
