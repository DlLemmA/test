<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { Check, ChevronLeft, Scan } from "@lucide/vue";
import ProcessDonePanel from "./ProcessDonePanel.vue";
import { statusLabel } from "./data";
import {
  back,
  customerById,
  itemsOfParcel,
  parcelById,
  saveWeight,
} from "./store";

const props = defineProps<{ id: number }>();

type PagerUnit = {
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

const units = computed<PagerUnit[]>(() =>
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

const weightInput = ref("");
const error = ref("");
const lastScanned = ref("");
const scanNotice = ref("");
const inputEl = ref<HTMLInputElement | null>(null);
const scrollEl = ref<HTMLElement | null>(null);

function demoTrack(index: number): string {
  return `TRK-${props.id}-${String(index + 1).padStart(2, "0")}`;
}

function focusInput(): void {
  error.value = "";
  weightInput.value = "";
  void nextTick(() => inputEl.value?.focus({ preventScroll: true }));
}

watch(
  () => current.value?.key,
  (key, oldKey) => {
    if (key && key !== oldKey) {
      focusInput();
      lastScanned.value = "";
      scanNotice.value = "";
      scrollEl.value?.scrollTo({ top: 0 });
    }
  },
);

onMounted(() => {
  if (!done.value) focusInput();
});

function simulateScan(): void {
  const unit = current.value;
  if (!unit) return;
  const code = unit.track || demoTrack(currentIndex.value);
  lastScanned.value = code;
  scanNotice.value = `Найден трек: ${code} · ${unit.name}`;
  void nextTick(() => inputEl.value?.focus({ preventScroll: true }));
}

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

    <ProcessDonePanel v-if="done" :id="id" />

    <div v-else-if="current" ref="scrollEl" class="scroll-area">
      <div class="page-gutter with-footer pc">
        <div class="status-line mt-4">
          <span class="status-dot warn" aria-hidden="true"></span>
          <span>
            Посылка №{{ id }} · {{ parcel ? statusLabel(parcel.status) : "" }} ·
            {{ parcel?.weightG ? `вес ${parcel.weightG} г` : "взвешивание" }}
          </span>
        </div>

        <div class="pc-head">
          <h1 class="pc-title mt-2">Взвешивание</h1>
          <p class="task-sub">Наведите камеру на штрихкод или внесите вес вручную.</p>
        </div>

        <div class="camera-panel" role="group" aria-label="Камера сканера, демо-режим">
          <div class="camera-top">
            <span class="camera-badge">Камера · демо</span>
            <span class="camera-count">Взвешено {{ processedCount }} из {{ units.length }}</span>
          </div>
          <div class="camera-frame">
            <span class="camera-reticle" aria-hidden="true"></span>
            <Scan :size="34" :stroke-width="1.5" aria-hidden="true" />
            <span class="camera-hint">Наведите камеру на штрихкод</span>
          </div>
          <div class="camera-bar">
            <span class="camera-last mono">{{ lastScanned || "—" }}</span>
            <button type="button" class="camera-scan-btn" @click="simulateScan">
              <Scan :size="18" :stroke-width="2.2" aria-hidden="true" />
              Сканировать
            </button>
          </div>
        </div>

        <div
          class="pc-pager"
          role="progressbar"
          aria-label="Взвешено треков"
          aria-valuemin="0"
          :aria-valuemax="units.length"
          :aria-valuenow="currentIndex"
        >
          <span
            v-for="(unit, index) in units"
            :key="unit.key"
            class="pc-bar"
            :class="{ done: unit.weight !== undefined, active: index === currentIndex }"
          ></span>
        </div>
        <div class="pc-caption">
          <span>Трек {{ currentIndex + 1 }} из {{ units.length }}</span>
          <span>Осталось {{ units.length - currentIndex }}</span>
        </div>

        <p v-if="scanNotice" class="pc-scan-notice" role="status">
          <Check :size="14" :stroke-width="2.5" aria-hidden="true" />
          {{ scanNotice }}
        </p>

        <Transition name="pc-card" mode="out-in">
          <div :key="current.key" class="group pc-card">
            <div class="pc-card__top">
              <span class="pc-item">{{ current.name }}</span>
              <span class="pc-meta">{{ current.quantity }} шт</span>
            </div>
            <p class="pc-sub">
              {{ current.customerName }} ·
              <span class="mono">{{ current.track || "Без трека" }}</span>
            </p>

            <div class="pc-field">
              <label class="pc-label" for="pcWeight">Вес этого трека</label>
              <div class="pc-display" :class="{ invalid: error }">
                <input
                  id="pcWeight"
                  ref="inputEl"
                  :value="weightInput"
                  type="text"
                  inputmode="numeric"
                  autocomplete="off"
                  placeholder="0"
                  aria-label="Вес этого трека в граммах"
                  :aria-invalid="error ? 'true' : undefined"
                  @input="onWeightInput"
                  @keydown.enter.prevent="save(false)"
                />
                <span class="pc-display__unit" aria-hidden="true">г</span>
              </div>
              <p v-if="error" class="field-error pc-center" role="alert">{{ error }}</p>
              <p v-else class="field-hint pc-center">
                Введите вес и нажмите «Сохранить». 0 г — пропустить трек.
              </p>
            </div>
          </div>
        </Transition>

        <div class="pc-skip">
          <button type="button" class="text-btn muted" @click="save(true)">
            Пропустить трек (0 г)
          </button>
        </div>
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
      <button v-if="done" type="button" class="btn btn-primary" @click="back">К посылке</button>
      <button
        v-else-if="current"
        type="button"
        class="btn btn-primary"
        @click="save(false)"
      >
        {{ currentIndex === units.length - 1 ? "Завершить" : "Сохранить" }}
      </button>
    </footer>
  </div>
</template>

<style scoped>
.pc-head {
  margin-top: var(--sp-4);
}
.pc-title {
  font-size: 28px;
  line-height: 1.12;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.camera-panel {
  margin-top: var(--sp-4);
  padding: var(--sp-3);
  border-radius: 20px;
  background: #100d15;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  box-shadow: 0 12px 32px rgba(16, 13, 21, 0.24);
}
.camera-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
}
.camera-badge {
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.camera-count {
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #d8d3dd;
}
.camera-frame {
  position: relative;
  height: 100px;
  border-radius: 14px;
  background: radial-gradient(circle at 50% 45%, #2a2633, #0b0910 72%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  color: #b8b2c0;
  overflow: hidden;
}
.camera-reticle {
  position: absolute;
  inset: var(--sp-3) 16%;
  border: 2px solid rgba(255, 155, 192, 0.72);
  border-radius: 12px;
}
.camera-hint {
  font-size: 12px;
  font-weight: 500;
  color: #d8d3dd;
}
.camera-bar {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}
.camera-last {
  flex: 1;
  min-width: 0;
  height: 44px;
  line-height: 44px;
  padding: 0 var(--sp-3);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
  color: #d8d3dd;
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.camera-scan-btn {
  flex: none;
  min-height: 44px;
  padding: 0 var(--sp-3);
  border: 0;
  border-radius: 12px;
  background: #ff9bc0;
  color: #1c0d13;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  font-size: 15px;
  font-weight: 700;
  white-space: nowrap;
}
.camera-scan-btn:active {
  background: #ff85ae;
}
.pc-pager {
  display: flex;
  gap: var(--sp-1);
  margin-top: var(--sp-4);
}
.pc-bar {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: var(--fill-2);
  transition: background-color 200ms ease;
}
.pc-bar.done {
  background: var(--ok);
}
.pc-bar.active {
  background: var(--tint);
}
.pc-caption {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-top: var(--sp-2);
  font-size: 13px;
  font-weight: 500;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.pc-scan-notice {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  margin-top: var(--sp-3);
  padding: var(--sp-2) var(--sp-3);
  border-radius: 12px;
  background: var(--ok-soft);
  color: var(--ok);
  font-size: 13px;
  font-weight: 600;
}
.pc-card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin-top: var(--sp-4);
  padding: var(--sp-4);
  border-radius: 20px;
}
.pc-card__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
}
.pc-item {
  font-size: 20px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.01em;
}
.pc-meta {
  font-size: 15px;
  color: var(--text-2);
  white-space: nowrap;
}
.pc-sub {
  font-size: 13px;
  color: var(--text-2);
}
.pc-field {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin-top: var(--sp-3);
}
.pc-label {
  font-size: 15px;
  font-weight: 600;
  text-align: center;
}
.pc-display {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  height: 104px;
  padding: 0 var(--sp-4);
  border: 2px solid var(--sep-strong);
  border-radius: 20px;
  background: var(--bg);
  transition:
    border-color 150ms ease,
    box-shadow 150ms ease;
}
.pc-display:focus-within {
  border-color: var(--tint);
  box-shadow: 0 0 0 4px var(--tint-soft);
}
.pc-display.invalid {
  border-color: var(--danger);
  box-shadow: 0 0 0 4px var(--danger-soft);
}
.pc-display input {
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  text-align: center;
  font-family: var(--mono);
  font-size: 44px;
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}
.pc-display input::placeholder {
  color: var(--text-3);
  font-weight: 400;
}
.pc-display__unit {
  flex: none;
  font-size: 20px;
  font-weight: 600;
  color: var(--text-2);
}
.pc-center {
  text-align: center;
}
.pc-skip {
  display: flex;
  justify-content: center;
  margin-top: var(--sp-3);
}
.pc-card-enter-active,
.pc-card-leave-active {
  transition:
    opacity 160ms ease,
    transform 200ms cubic-bezier(0.32, 0.72, 0, 1);
}
.pc-card-enter-from {
  opacity: 0;
  transform: translateX(20px);
}
.pc-card-leave-to {
  opacity: 0;
  transform: translateX(-20px);
}
@media (prefers-reduced-motion: reduce) {
  .pc-bar,
  .pc-card-enter-active,
  .pc-card-leave-active,
  .pc-display {
    transition: none;
  }
}
</style>
