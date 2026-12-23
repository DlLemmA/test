<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { ChevronLeft, Scan } from "@lucide/vue";
import ProcessDonePanel from "./ProcessDonePanel.vue";
import { itemsWord, statusLabel, tracksCount } from "./data";
import { normalizeTrack, parcelTrackGroups, splitGrams, type TrackGroup } from "./receiving";
import { back, db, itemsOfParcel, parcelById, saveTrackLost, saveTrackWeight } from "./store";

const props = defineProps<{ id: number }>();

const parcel = computed(() => parcelById(props.id));
const groups = computed(() => parcelTrackGroups(itemsOfParcel(props.id), db.customers));
const remainingGroups = computed(() => groups.value.filter((group) => !group.done));
const lostGroups = computed(() => groups.value.filter((group) => !group.scanned));
const weighedCount = computed(() => groups.value.filter((group) => group.done).length);
const remainingCount = computed(() => remainingGroups.value.length);
const done = computed(() => groups.value.length > 0 && remainingCount.value === 0);
const progress = computed(() =>
  groups.value.length ? Math.round((weighedCount.value / groups.value.length) * 100) : 0,
);

const activeNorm = ref<string | null>(null);
const activeGroup = computed<TrackGroup | null>(
  () => groups.value.find((group) => group.norm === activeNorm.value) ?? null,
);

const weightInput = ref("");
const shareDrafts = ref<Record<string, string>>({});
const error = ref("");
const lastScanned = ref("");
const scanError = ref("");
const manualTrack = ref("");
const lostOpen = ref(false);
const inputEl = ref<HTMLInputElement | null>(null);
const manualEl = ref<HTMLInputElement | null>(null);

function focusWeight(): void {
  void nextTick(() => {
    inputEl.value?.focus();
    inputEl.value?.select();
  });
}

function focusManual(): void {
  void nextTick(() => manualEl.value?.focus());
}

function openGroup(group: TrackGroup): void {
  activeNorm.value = group.norm;
  weightInput.value = group.weight !== undefined ? String(group.weight) : "";
  const drafts: Record<string, string> = {};
  for (const unit of group.units) {
    drafts[unit.key] = unit.weight !== undefined ? String(unit.weight) : "";
  }
  shareDrafts.value = drafts;
  error.value = "";
  scanError.value = "";
  manualTrack.value = "";
  focusWeight();
}

function handleTrack(rawCode: string): boolean {
  const code = rawCode.trim();
  if (!code) {
    focusManual();
    return false;
  }
  const group = groups.value.find((entry) => entry.norm === normalizeTrack(code));
  if (!group) {
    scanError.value = `Трек ${code} не найден в посылке №${props.id}`;
    return false;
  }
  lastScanned.value = group.track;
  openGroup(group);
  return true;
}

function simulateScan(): void {
  const group = remainingGroups.value[0];
  if (!group) return;
  handleTrack(group.track);
}

function submitManual(): void {
  handleTrack(manualTrack.value);
}

function closeTicket(): void {
  activeNorm.value = null;
  weightInput.value = "";
  shareDrafts.value = {};
  error.value = "";
  scanError.value = "";
  focusManual();
}

function cancelTicket(): void {
  closeTicket();
}

function onToggleLost(group: TrackGroup, event: Event): void {
  saveTrackLost(props.id, group.track, (event.target as HTMLInputElement).checked);
}

function onWeightInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  weightInput.value = target.value.replace(/\D/g, "").slice(0, 6);
  target.value = weightInput.value;
  if (error.value) error.value = "";
  const active = activeGroup.value;
  if (!active || active.items.length <= 1) return;
  const keys = active.items.map((entry) => entry.key);
  const next = { ...shareDrafts.value };
  if (!weightInput.value) {
    for (const key of keys) next[key] = "";
  } else {
    const shares = splitGrams(Number(weightInput.value), keys.length);
    keys.forEach((key, index) => {
      next[key] = String(shares[index] ?? 0);
    });
  }
  shareDrafts.value = next;
}

function onShareInput(key: string, event: Event): void {
  const target = event.target as HTMLInputElement;
  const digits = target.value.replace(/\D/g, "").slice(0, 6);
  target.value = digits;
  const next = { ...shareDrafts.value, [key]: digits };
  shareDrafts.value = next;
  if (error.value) error.value = "";
  const active = activeGroup.value;
  if (!active) return;
  const keys = active.items.map((entry) => entry.key);
  const any = keys.some((entryKey) => (next[entryKey] ?? "") !== "");
  const total = keys.reduce((sum, entryKey) => sum + Number(next[entryKey] || 0), 0);
  weightInput.value = any ? String(total) : "";
}

function save(skip = false): void {
  const group = activeGroup.value;
  if (!group) return;
  if (skip) {
    saveTrackWeight(props.id, group.track, 0);
    closeTicket();
    return;
  }
  if (group.items.length > 1) {
    const shares: number[] = [];
    for (const unit of group.units) {
      const raw = shareDrafts.value[unit.key] ?? "";
      const value = Number(raw);
      if (!raw || !Number.isFinite(value)) {
        error.value = "Укажите вес у каждого товара";
        return;
      }
      shares.push(value);
    }
    const total = shares.reduce((sum, value) => sum + value, 0);
    if (total <= 0) {
      error.value = "Введите вес в граммах — или пропустите трек";
      return;
    }
    saveTrackWeight(props.id, group.track, total, shares);
    closeTicket();
    return;
  }
  const value = Number(weightInput.value);
  if (!weightInput.value || !Number.isFinite(value) || value <= 0) {
    error.value = "Введите вес в граммах — или пропустите трек";
    inputEl.value?.focus();
    return;
  }
  saveTrackWeight(props.id, group.track, value);
  closeTicket();
}

onMounted(() => {
  if (!done.value && !activeGroup.value) focusManual();
});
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

    <div v-else-if="groups.length === 0" class="scroll-area">
      <div class="empty-state">
        <p class="empty-title">Нет треков для взвешивания</p>
        <p class="empty-text">В этой посылке нет товаров с трек-номерами.</p>
        <button type="button" class="btn btn-tonal" @click="back">К посылке</button>
      </div>
    </div>

    <template v-else>
      <div class="scroll-area">
        <div class="page-gutter with-footer">
          <div class="task-header">
            <div class="status-line">
              <span class="status-dot warn" aria-hidden="true"></span>
              <span>
                Посылка №{{ id }} · {{ parcel ? statusLabel(parcel.status) : "" }} ·
                {{ parcel?.weightG ? `вес ${parcel.weightG} г` : "взвешивание" }}
              </span>
            </div>
            <h1 class="task-title mt-2">
              {{ activeGroup ? "Вес трека" : "Взвешивание" }}
            </h1>
            <p v-if="activeGroup" class="task-sub">
              Проверьте товар и введите вес этого трека. После сохранения сканер снова готов.
            </p>
            <p v-else class="task-sub">
              Сканируйте трек на этикетке и введите вес. Если трек у нескольких товаров, вес
              разделится между ними.
            </p>
            <div
              class="progress-track"
              role="progressbar"
              aria-label="Взвешено треков"
              aria-valuemin="0"
              :aria-valuemax="groups.length"
              :aria-valuenow="weighedCount"
            >
              <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
            </div>
            <div class="progress-caption">
              <span>Взвешено {{ weighedCount }} из {{ groups.length }}</span>
              <span>
                {{ remainingCount > 0 ? `Осталось ${tracksCount(remainingCount)}` : "Готово" }}
              </span>
            </div>
          </div>

          <template v-if="!activeGroup">
            <div class="camera-panel" role="group" aria-label="Камера сканера, демо-режим">
              <div class="camera-top">
                <span class="camera-badge">Камера · демо</span>
                <span class="camera-count">Сканер — основной способ</span>
              </div>
              <div class="camera-frame">
                <span class="camera-reticle" aria-hidden="true"></span>
                <Scan :size="34" :stroke-width="1.5" aria-hidden="true" />
                <span class="camera-hint">Наведите камеру на штрихкод трека</span>
              </div>
              <div class="camera-bar">
                <span class="camera-last mono">{{ lastScanned || "—" }}</span>
                <button
                  type="button"
                  class="camera-scan-btn"
                  :disabled="remainingGroups.length === 0"
                  @click="simulateScan"
                >
                  <Scan :size="18" :stroke-width="2.2" aria-hidden="true" />
                  Сканировать
                </button>
              </div>
            </div>

            <p v-if="scanError" class="field-error scan-error" role="alert">{{ scanError }}</p>

            <form class="manual-track" @submit.prevent="submitManual">
              <label class="field-label" for="manualTrackInput">Трек-номер вручную</label>
              <div class="manual-track__row">
                <input
                  id="manualTrackInput"
                  ref="manualEl"
                  v-model="manualTrack"
                  class="track-input"
                  type="text"
                  autocomplete="off"
                  autocapitalize="characters"
                  :placeholder="
                    remainingGroups[0]?.track
                      ? `Например, ${remainingGroups[0].track}`
                      : 'Например, SV-101'
                  "
                  list="remainingTrackCodes"
                />
                <button type="submit" class="btn btn-tonal manual-track__submit">Найти</button>
              </div>
              <datalist id="remainingTrackCodes">
                <option v-for="group in remainingGroups" :key="group.norm" :value="group.track" />
              </datalist>
              <p class="field-hint">
                Если камера недоступна, введите номер с этикетки. Трек ищется среди всех товаров
                посылки.
              </p>
            </form>

            <section class="lost-section" aria-label="Потерянные треки">
              <button
                type="button"
                class="text-btn lost-toggle"
                :aria-expanded="lostOpen"
                @click="lostOpen = !lostOpen"
              >
                {{ lostOpen ? "Скрыть потерянные треки" : "Трека нет в посылке?" }}
              </button>
              <div v-if="lostOpen" class="lost-body">
                <p class="field-hint">
                  Отметьте треки, которых нет в посылке. Отсканированный трек уже нельзя отметить
                  потерянным.
                </p>
                <div v-if="lostGroups.length" class="group">
                  <div v-for="group in lostGroups" :key="group.norm" class="lost-row">
                    <div class="lost-info">
                      <span class="lost-track">{{ group.track }}</span>
                      <span class="lost-meta">
                        {{ group.items.map((entry) => entry.item.name).join(", ") }} ·
                        {{
                          [...new Set(group.items.map((entry) => entry.customerName))].join(", ")
                        }}
                      </span>
                    </div>
                    <label class="lost-check">
                      <input
                        type="checkbox"
                        :checked="group.lost"
                        @change="onToggleLost(group, $event)"
                      />
                      <span>Потерян</span>
                    </label>
                  </div>
                </div>
                <p v-else class="field-hint">Нет треков, доступных для отметки.</p>
              </div>
            </section>
          </template>

          <section v-else class="section section-tight" aria-label="Вес найденного трека">
            <div class="group ticket">
              <div class="ticket__head">
                <span class="caption">Найден трек</span>
                <button type="button" class="text-btn muted" @click="cancelTicket">
                  Другой трек
                </button>
              </div>
              <div class="ticket-code">{{ activeGroup.track }}</div>

              <div class="ticket__items">
                <div v-for="entry in activeGroup.items" :key="entry.key" class="ticket__item">
                  <div class="ticket__item-info">
                    <span class="ticket-name">{{ entry.item.name }}</span>
                    <span class="ticket-meta">
                      <span>{{ entry.customerName }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ entry.item.quantity }} шт</span>
                    </span>
                  </div>
                  <label v-if="activeGroup.items.length > 1" class="share-field">
                    <span class="sr-only">Вес для «{{ entry.item.name }}», г</span>
                    <input
                      class="share-field__input"
                      type="text"
                      inputmode="numeric"
                      autocomplete="off"
                      placeholder="0"
                      :value="shareDrafts[entry.key] ?? ''"
                      @input="onShareInput(entry.key, $event)"
                    />
                    <span class="share-field__unit" aria-hidden="true">г</span>
                  </label>
                </div>
              </div>

              <p v-if="activeGroup.items.length > 1" class="split-note">
                Вес разделится на {{ itemsWord(activeGroup.items.length) }} — доли можно поправить.
              </p>

              <div class="stack gap-2">
                <label class="field-label" for="weightInput">Вес этого трека</label>
                <div class="weight-field" :class="{ invalid: error }">
                  <input
                    id="weightInput"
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
                  <span class="weight-unit" aria-hidden="true">г</span>
                </div>
                <p v-if="error" class="field-error" role="alert">{{ error }}</p>
                <p v-else class="field-hint">
                  Введите вес и нажмите «Сохранить». 0 г — пропустить трек.
                </p>
              </div>

              <button type="button" class="text-btn muted ticket__skip" @click="save(true)">
                Пропустить трек (0 г)
              </button>
            </div>
          </section>
        </div>
      </div>

      <footer v-if="activeGroup" class="task-footer">
        <button type="button" class="btn btn-primary" @click="save(false)">
          {{ activeGroup.weight !== undefined ? "Перезаписать вес" : "Сохранить вес" }}
        </button>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.camera-panel {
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
  height: 112px;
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
.camera-scan-btn:disabled {
  opacity: 0.5;
}
.scan-error {
  margin-top: var(--sp-3);
}
.manual-track {
  margin-top: var(--sp-4);
}
.manual-track__row {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}
.manual-track__submit {
  flex: none;
  min-height: 48px;
  padding-inline: var(--sp-3);
  border-radius: 12px;
  font-size: 15px;
  font-weight: 600;
}
.manual-track .field-hint {
  margin-top: var(--sp-2);
}
.lost-section {
  margin-top: var(--sp-4);
}
.lost-toggle {
  min-height: 44px;
  padding-inline: 0;
  font-size: 15px;
  font-weight: 600;
}
.lost-body {
  margin-top: var(--sp-1);
}
.lost-body .field-hint {
  margin: 0 0 var(--sp-2);
}
.lost-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
}
.lost-row + .lost-row {
  border-top: 1px solid var(--sep);
}
.lost-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.lost-track {
  font-family: var(--mono);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.01em;
  overflow-wrap: anywhere;
}
.lost-meta {
  font-size: 13px;
  color: var(--text-2);
}
.lost-check {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-height: 44px;
  flex: none;
  color: var(--text-2);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.lost-check input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--danger);
}
.ticket__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
}
.ticket__items {
  display: flex;
  flex-direction: column;
}
.ticket__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-2) 0;
}
.ticket__item-info {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.ticket__item + .ticket__item {
  border-top: 1px solid var(--sep);
}
.ticket__item .ticket-name {
  font-size: 17px;
}
.share-field {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: var(--sp-1);
  min-height: 44px;
}
.share-field__input {
  width: 76px;
  height: 44px;
  padding: 0 var(--sp-2);
  border: 1px solid var(--sep-strong);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  font-family: var(--mono);
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.share-field__input:focus {
  outline: none;
  border-color: var(--tint);
  box-shadow: 0 0 0 3px var(--tint-soft);
}
.share-field__unit {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-2);
}
.split-note {
  margin: 0;
  padding: var(--sp-2) var(--sp-3);
  border-radius: 12px;
  background: var(--tint-soft);
  color: var(--tint-strong);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}
.ticket__skip {
  align-self: center;
  min-height: 44px;
}
</style>
