<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef } from "vue";
import { toastState } from "@/core/state";
import { I, byn, kg, t } from "@/core/utils";
import { customerLabel } from "@/features/customers/kernel/presentation/CustomerPresentation";
import { ITEM_FORMS, TRACK_FORMS } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { shippingInfoComplete } from "@/features/parcels/kernel/domain";
import { isUnitDone } from "../model/Receiving";
import { useReceivingFlow, type ReceivingStore } from "../useReceivingFlow";
import type { Scanner } from "../adapters/scanner";

const props = defineProps<{
  parcelId: number;
  store: ReceivingStore;
  scanner: Scanner;
  onComplete: () => void;
  onClosed: () => void;
}>();

const dialogEl = useTemplateRef<HTMLDialogElement>("dialogEl");
const videoEl = useTemplateRef<HTMLVideoElement>("videoEl");
const flashEl = useTemplateRef<HTMLElement>("flashEl");
const flowErrorEl = useTemplateRef<HTMLElement>("flowErrorEl");
const codeInputEl = useTemplateRef<HTMLInputElement>("codeInputEl");
const weightInputEl = useTemplateRef<HTMLInputElement>("weightInputEl");
const manualFormEl = useTemplateRef<HTMLFormElement>("manualFormEl");

const loaded = ref(false);
const lastCode = ref("");
const announcement = ref("");
const weightError = ref(false);
const manualError = ref("");
const search = ref("");

const flow = useReceivingFlow(props.parcelId, {
  store: props.store,
  scanner: props.scanner,
  notify: (message, type) => toastState.add({ message, type }),
  video: () => videoEl.value,
  onScan(found, code) {
    lastCode.value = code;
    flashScan(found);
    playScanTone(found);
    announce(found ? `Трек ${code} найден` : `Трек ${code} не найден в посылке №${props.parcelId}`);
  },
  onFocus(target) {
    // Keep focus inside the same user gesture so iOS opens the keyboard.
    void nextTick(() => {
      if (target === "error") flowErrorEl.value?.focus();
      else {
        weightInputEl.value?.focus();
        weightInputEl.value?.select();
      }
    });
  },
  onComplete() {
    dialogEl.value?.close();
    props.onComplete();
  },
});

const ready = flow.ready.then(() => {
  loaded.value = true;
});
defineExpose({ ready });

const {
  state,
  facts,
  cameraOn,
  error,
  hint,
  startScanning,
  startManual,
  back,
  backToScan,
  scan,
  choose,
  ticket,
  nextSibling,
  skip,
  weight,
  setLost,
  manualWeights,
  finish,
  confirm,
  toggleCamera,
  retry,
} = flow;

const title = computed(() => (loaded.value ? `Посылка №${state.value.parcel.id}` : "Загрузка…"));
const headerLabel = computed(() => (facts.value.isRescan ? "Сохранить" : "Принять товары"));
const progressText = computed(
  () =>
    `${facts.value.units - facts.value.remaining} / ${t(TRACK_FORMS, facts.value.units)} · ${facts.value.totalWeightG} г`,
);
const progressWidth = computed(
  () =>
    `${facts.value.units ? ((facts.value.units - facts.value.remaining) / facts.value.units) * 100 : 100}%`,
);
const hasShippingInfo = computed(() => shippingInfoComplete(state.value.parcel));

const startScanLabel = `${I.scan} Начать сканирование`;
const saveAllLabel = `${I.check} Сохранить веса`;

function customerName(customerId: number): string {
  const customer = state.value.customers.find((entry) => entry.id === customerId);
  return customer ? customerLabel(customer) : "";
}

const activeUnit = computed(() => {
  const key = state.value.activeKey;
  return key ? state.value.byKey.get(key) : undefined;
});
const activeItem = computed(() => {
  const unit = activeUnit.value;
  return unit ? state.value.items.find((item) => item.id === unit.itemId) : undefined;
});
const currentWeight = computed(() => {
  const unit = activeUnit.value;
  return unit ? state.value.weights.get(unit.key) : undefined;
});
const saveWeightLabel = computed(
  () => `${I.check} ${currentWeight.value ? "Перезаписать вес" : "Сохранить вес"}`,
);
const confirmLabel = computed(
  () => `${I.check} ${facts.value.isRescan ? "Сохранить веса" : "Принять товары"}`,
);

const siblings = computed(() => {
  const unit = activeUnit.value;
  if (!unit) return [];
  return state.value.units
    .filter((candidate) => candidate.itemId === unit.itemId)
    .map((candidate) => {
      const candidateWeight = state.value.weights.get(candidate.key);
      const cls =
        candidate.key === unit.key
          ? "is-current"
          : isUnitDone(state.value, candidate)
            ? "is-done"
            : "";
      return {
        key: candidate.key,
        cls,
        label: `${candidateWeight ? I.check : ""}${candidate.idx + 1}${candidateWeight ? ` · ${candidateWeight} г` : ""}`,
      };
    });
});
const itemUnitCount = computed(() => {
  const unit = activeUnit.value;
  return unit
    ? state.value.units.filter((candidate) => candidate.itemId === unit.itemId).length
    : 0;
});
const hasSibling = computed(
  () =>
    !!activeUnit.value && siblings.value.some((sibling) => sibling.key !== activeUnit.value?.key),
);

const choices = computed(() =>
  state.value.choices.flatMap((key) => {
    const unit = state.value.byKey.get(key);
    if (!unit) return [];
    const item = state.value.items.find((entry) => entry.id === unit.itemId);
    if (!item) return [];
    const list = state.value.units.filter((candidate) => candidate.itemId === unit.itemId);
    const weightG = state.value.weights.get(unit.key);
    return [
      {
        key: unit.key,
        name: item.name,
        detail: `${customerName(item.customerId)} · ${unit.idx + 1}/${list.length}${weightG ? ` · ${weightG} г` : ""}`,
      },
    ];
  }),
);

const manualItems = computed(() => {
  const pendingIds = new Set(
    state.value.units
      .filter(
        (unit) => !state.value.lost.has(unit.itemId) && !(state.value.weights.get(unit.key)! > 0),
      )
      .map((unit) => unit.itemId),
  );
  const listed = state.value.items.filter((item) =>
    state.value.units.some((unit) => unit.itemId === item.id),
  );
  // Keep each item's tracks in order; only move whole items with open weights up.
  const ordered = [
    ...listed.filter((item) => pendingIds.has(item.id)),
    ...listed.filter((item) => !pendingIds.has(item.id)),
  ];
  const term = search.value.trim().toLowerCase();
  return ordered.map((item) => {
    const units = state.value.units.filter((unit) => unit.itemId === item.id);
    const itemLost = state.value.lost.has(item.id);
    const needle = `${item.name} ${customerName(item.customerId)} ${units
      .map((unit) => unit.track)
      .join(" ")}`.toLowerCase();
    return {
      id: item.id,
      name: item.name,
      customer: customerName(item.customerId),
      lost: itemLost,
      needle,
      hidden: !!term && !needle.includes(term),
      units: units.map((unit) => ({
        key: unit.key,
        idx: unit.idx,
        track: unit.track,
        fieldId: `mw_${unit.key.replace(":", "_")}`,
        value: state.value.weights.get(unit.key) ?? "",
        label: `Вес трека ${unit.idx + 1} товара ${item.name}`,
      })),
    };
  });
});

let audio: AudioContext | null = null;

function primeAudio(): void {
  if (typeof AudioContext === "undefined") return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume();
}

function playScanTone(found: boolean): void {
  if (!audio || audio.state !== "running") return;
  const now = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(found ? 880 : 220, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.13);
}

let flashTimer: number | undefined;

function flashScan(found: boolean): void {
  const flash = flashEl.value;
  if (!flash) return;
  if (flashTimer !== undefined) window.clearTimeout(flashTimer);
  flash.classList.remove("is-found", "is-unknown");
  // Reading layout restarts the animation for a rapid second scan.
  void flash.offsetWidth;
  flash.classList.add(found ? "is-found" : "is-unknown");
  // Reduced motion gets a static tint instead of a nearly invisible 1ms flash.
  flashTimer = window.setTimeout(() => {
    flash.classList.remove("is-found", "is-unknown");
    flashTimer = undefined;
  }, 320);
}

function announce(message: string): void {
  announcement.value = message;
}

function closeAudio(): void {
  if (audio && audio.state !== "closed") void audio.close();
  audio = null;
}

function closeDialog(): void {
  dialogEl.value?.close();
}

function onDialogClose(): void {
  flow.close();
  if (flashTimer !== undefined) window.clearTimeout(flashTimer);
  closeAudio();
  props.onClosed();
}

function onScanSubmit(event: Event): void {
  event.preventDefault();
  const input = codeInputEl.value;
  const code = input?.value.trim() ?? "";
  if (!code) return;
  input!.value = "";
  scan(code);
}

function onWeightSubmit(event: Event): void {
  event.preventDefault();
  const input = weightInputEl.value;
  const raw = input?.value.trim() ?? "";
  const grams = Number(raw);
  if (raw === "" || !Number.isFinite(grams) || grams < 0) {
    weightError.value = true;
    input?.setAttribute("aria-invalid", "true");
    input?.focus();
    return;
  }
  weightError.value = false;
  input?.setAttribute("aria-invalid", "false");
  const key = state.value.activeKey;
  if (key) void weight(key, grams);
}

function onWeightInput(): void {
  weightError.value = false;
  weightInputEl.value?.removeAttribute("aria-invalid");
}

function onManualSubmit(event: Event): void {
  event.preventDefault();
  const values: { key: string; grams: number }[] = [];
  let invalid = false;
  manualFormEl.value?.querySelectorAll<HTMLInputElement>("[data-weight-key]").forEach((input) => {
    const raw = input.value.trim();
    if (!raw || input.disabled) return;
    const grams = Number(raw);
    if (!Number.isFinite(grams) || grams < 0) {
      input.setAttribute("aria-invalid", "true");
      invalid = true;
      return;
    }
    input.setAttribute("aria-invalid", "false");
    const key = input.dataset.weightKey!;
    if (state.value.weights.get(key) === grams && state.value.done.has(key)) return;
    values.push({ key, grams });
  });
  if (invalid) {
    manualError.value = "Проверьте выделенные веса — число от 0 граммов.";
    return;
  }
  manualError.value = "";
  void manualWeights(values);
}

function onManualWeightInput(event: Event): void {
  manualError.value = "";
  (event.target as HTMLInputElement).removeAttribute("aria-invalid");
}

function onLostChange(event: Event, itemId: number): void {
  void setLost(itemId, (event.target as HTMLInputElement).checked);
}

onMounted(() => dialogEl.value?.showModal());
onUnmounted(() => {
  if (flashTimer !== undefined) window.clearTimeout(flashTimer);
  closeAudio();
});
</script>

<template>
  <dialog
    id="receiveFlow"
    ref="dialogEl"
    class="rf-dialog"
    aria-labelledby="rfTitle"
    @close="onDialogClose"
    @pointerdown="primeAudio"
    @submit="primeAudio"
  >
    <div class="rf">
      <header class="rf-topbar">
        <button
          type="button"
          class="rf-icon-btn"
          id="rfClose"
          aria-label="Закрыть"
          @click="closeDialog"
          v-html="I.x"
        ></button>
        <div class="rf-heading">
          <b id="rfTitle">{{ title }}</b>
          <span id="rfProgress">{{ progressText }}</span>
        </div>
        <button type="button" class="rf-top-action" id="rfHeaderDone" @click="finish">
          {{ headerLabel }}
        </button>
      </header>
      <div class="rf-progress-track" aria-hidden="true">
        <div id="rfProgressBar" :style="{ width: progressWidth }"></div>
      </div>
      <div
        id="rfFlowError"
        ref="flowErrorEl"
        class="rf-flow-error"
        role="alert"
        tabindex="-1"
        :hidden="!error"
      >
        <span id="rfFlowErrorText">{{ error?.message ?? "" }}</span>
        <button type="button" id="rfFlowRetry" @click="retry">
          {{ error?.label ?? "Повторить" }}
        </button>
      </div>
      <div class="rf-camera">
        <video id="rfVideo" ref="videoEl" muted playsinline autoplay></video>
        <div class="rf-reticle" aria-hidden="true"></div>
        <div id="rfFlash" ref="flashEl" class="rf-flash" aria-hidden="true"></div>
        <p class="rf-hint" id="rfHint">{{ hint }}</p>
        <div class="rf-last" id="rfLast" aria-hidden="true">{{ lastCode }}</div>
        <p class="visually-hidden" id="rfAnnouncement" aria-live="polite" aria-atomic="true">
          {{ announcement }}
        </p>
      </div>
      <section id="rfSheet" class="rf-sheet">
        <template v-if="loaded">
          <template v-if="state.step === 'start'">
            <div class="rf-grab"></div>
            <h2 class="rf-title">Приёмка товаров</h2>
            <p class="rf-sub">
              {{ t(TRACK_FORMS, state.units.length) }} · {{ t(ITEM_FORMS, state.items.length) }}.
              Сканируйте по одному — вес сохраняется сразу.
            </p>
            <button
              type="button"
              class="rf-primary"
              id="rfStart"
              data-action="startScanning"
              autofocus
              @click="startScanning"
              v-html="startScanLabel"
            ></button>
            <button
              type="button"
              class="rf-secondary"
              id="rfManualStart"
              data-action="startManual"
              @click="startManual"
            >
              Ввести веса списком
            </button>
            <p class="rf-note">Камеру можно выключить: трек всегда можно ввести с клавиатуры.</p>
          </template>

          <template v-else-if="state.step === 'scanning'">
            <form class="rf-scanbar" id="rfScanForm" @submit="onScanSubmit">
              <label class="visually-hidden" for="rfCodeInput">Трек-номер</label>
              <input
                id="rfCodeInput"
                ref="codeInputEl"
                name="code"
                type="text"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="characters"
                spellcheck="false"
                enterkeyhint="done"
                placeholder="Ввести трек вручную"
              />
              <button
                type="submit"
                class="rf-send"
                aria-label="Найти трек"
                v-html="I.arrowRight"
              ></button>
            </form>
            <div class="rf-scan-actions">
              <button
                type="button"
                class="rf-link"
                id="rfToggleCamera"
                data-action="toggleCamera"
                @click="toggleCamera"
              >
                {{ cameraOn ? "Остановить камеру" : "Включить камеру" }}
              </button>
              <button
                type="button"
                class="rf-link"
                id="rfOpenManual"
                data-action="startManual"
                @click="startManual"
              >
                Все треки списком
              </button>
            </div>
          </template>

          <template v-else-if="state.step === 'ticket' && activeUnit && activeItem">
            <div class="rf-grab"></div>
            <div class="rf-ticket-head">
              <span class="rf-pill"> Трек {{ activeUnit.idx + 1 }} из {{ itemUnitCount }} </span>
              <span class="rf-ticket-customer">{{ customerName(activeItem.customerId) }}</span>
            </div>
            <h2 class="rf-ticket-title">{{ activeItem.name }}</h2>
            <div class="rf-track">{{ activeUnit.track }}</div>
            <div
              v-if="siblings.length > 1"
              class="rf-siblings"
              role="group"
              aria-label="Треки этого товара"
            >
              <button
                v-for="sibling in siblings"
                :key="sibling.key"
                type="button"
                class="rf-chip"
                :class="sibling.cls"
                data-action="ticket"
                :data-key="sibling.key"
                :data-sibling="sibling.key"
                :aria-current="sibling.key === state.activeKey ? 'true' : undefined"
                @click="ticket(sibling.key)"
                v-html="sibling.label"
              ></button>
            </div>
            <form class="rf-weight-form" id="rfWeightForm" @submit="onWeightSubmit">
              <label class="rf-weight-label" for="rfWeight">Вес этого трека, г</label>
              <input
                id="rfWeight"
                ref="weightInputEl"
                name="weight"
                class="rf-weight-input"
                type="number"
                inputmode="numeric"
                enterkeyhint="done"
                min="0"
                step="1"
                required
                autocomplete="off"
                :value="currentWeight ?? ''"
                @input="onWeightInput"
              />
              <p id="rfWeightError" class="rf-error" role="alert" :hidden="!weightError">
                Введите вес — число от 0 граммов.
              </p>
              <button
                type="submit"
                class="rf-primary"
                id="rfSaveWeight"
                v-html="saveWeightLabel"
              ></button>
            </form>
            <p class="rf-keyhint">Коснитесь поля — клавиатура откроется сразу.</p>
            <div class="rf-row">
              <label class="rf-lost-check rf-lost-check--button">
                <input
                  type="checkbox"
                  class="pay-summary__input"
                  id="rfLost"
                  data-action="lost"
                  :name="`lost_${activeItem.id}`"
                  @change="onLostChange($event, activeItem.id)"
                />
                <span>Потерян</span>
              </label>
              <button
                type="button"
                class="rf-secondary"
                id="rfSkip"
                data-action="skip"
                @click="skip"
              >
                Пропустить
              </button>
            </div>
            <button
              v-if="hasSibling"
              type="button"
              class="rf-link"
              id="rfSiblingNext"
              data-action="nextSibling"
              @click="nextSibling"
            >
              Следующий трек товара →
            </button>
          </template>

          <template v-else-if="state.step === 'choose'">
            <div class="rf-grab"></div>
            <h2 class="rf-title">Трек у нескольких товаров</h2>
            <p class="rf-sub">Выберите товар для трека {{ state.code }}</p>
            <div class="rf-choices">
              <button
                v-for="choice in choices"
                :key="choice.key"
                type="button"
                class="rf-choice"
                data-action="choose"
                :data-key="choice.key"
                :data-choose="choice.key"
                @click="choose(choice.key)"
              >
                <b>{{ choice.name }}</b>
                <span>{{ choice.detail }}</span>
              </button>
            </div>
            <button
              type="button"
              class="rf-link"
              id="rfChooseBack"
              data-action="back"
              @click="back"
            >
              ← Сканировать другой
            </button>
          </template>

          <template v-else-if="state.step === 'unknown'">
            <div class="rf-grab"></div>
            <h2 class="rf-title">Трек не найден</h2>
            <div class="rf-track">{{ state.code }}</div>
            <p class="rf-sub">
              Этого трека нет в посылке №{{ state.parcel.id }}. Проверьте номер или выберите товар
              вручную.
            </p>
            <button
              type="button"
              class="rf-primary"
              id="rfUnknownManual"
              data-action="startManual"
              @click="startManual"
            >
              Выбрать товар вручную
            </button>
            <button
              type="button"
              class="rf-secondary"
              id="rfUnknownRetry"
              data-action="back"
              @click="back"
            >
              Сканировать ещё
            </button>
          </template>

          <template v-else-if="state.step === 'manual'">
            <div class="rf-grab"></div>
            <h2 class="rf-title">Все треки списком</h2>
            <p class="rf-sub">Сначала товары с незаполненными весами.</p>
            <label class="visually-hidden" for="rfSearch">Поиск товара или трека</label>
            <input
              id="rfSearch"
              v-model="search"
              type="search"
              class="rf-search"
              placeholder="Найти товар или трек"
            />
            <form
              id="rfManualForm"
              ref="manualFormEl"
              class="rf-manual-form"
              @submit="onManualSubmit"
            >
              <p id="rfManualError" class="rf-error" role="alert" :hidden="!manualError">
                {{ manualError }}
              </p>
              <p v-if="!manualItems.length" class="rf-sub">В этой посылке нет треков.</p>
              <div
                v-for="item in manualItems"
                :key="item.id"
                class="rf-manual-item"
                :data-item-id="item.id"
                :data-search="item.needle"
                :data-lost="item.lost ? 'true' : undefined"
                :hidden="item.hidden"
              >
                <div class="rf-manual-name">{{ item.name }}<span>{{ item.customer }}</span></div>
                <div v-for="unit in item.units" :key="unit.key" class="rf-manual-row">
                  <span class="rf-manual-track">{{ unit.track }}</span>
                  <label class="visually-hidden" :for="unit.fieldId">{{ unit.label }}</label>
                  <input
                    :id="unit.fieldId"
                    :data-weight-key="unit.key"
                    class="rf-manual-weight"
                    type="number"
                    inputmode="numeric"
                    min="0"
                    step="1"
                    placeholder="г"
                    :value="unit.value"
                    :disabled="item.lost"
                    @input="onManualWeightInput"
                  />
                </div>
                <div class="rf-manual-actions">
                  <label class="rf-lost-check">
                    <input
                      type="checkbox"
                      class="pay-summary__input"
                      data-action="lostItem"
                      :data-item-id="item.id"
                      :name="`lost_${item.id}`"
                      :checked="item.lost"
                      @change="onLostChange($event, item.id)"
                    />
                    <span>Потерян</span>
                  </label>
                </div>
              </div>
              <button
                type="submit"
                class="rf-primary"
                id="rfSaveAll"
                v-html="saveAllLabel"
              ></button>
            </form>
            <button
              type="button"
              class="rf-link"
              id="rfBackScan"
              data-action="backToScan"
              @click="backToScan"
            >
              ← К сканеру
            </button>
          </template>

          <template v-else-if="state.step === 'finish'">
            <div class="rf-grab"></div>
            <h2 class="rf-title">{{ facts.isRescan ? "Сохранить веса" : "Принять товары" }}</h2>
            <p class="rf-sub">
              Взвешено {{ facts.weighed }} из {{ t(TRACK_FORMS, facts.units) }} ·
              {{ facts.totalWeightG }} г товаров
            </p>
            <p class="rf-sub rf-shipping">
              Вес всей посылки {{ kg(state.parcel.boxWeightG ?? 0) }} кг · доставка
              {{ byn(state.parcel.shippingCostBYN ?? 0) }}
            </p>
            <div v-if="facts.remaining" class="rf-warn">
              Не обработано {{ t(TRACK_FORMS, facts.remaining) }} —
              {{ facts.isRescan ? "веса можно сохранить позже" : "можно принять и без них" }}.
            </div>
            <div v-if="!hasShippingInfo" class="rf-warn">
              Вес посылки и доставка вводятся при отправке. Заполните их в редактировании посылки.
            </div>
            <div class="rf-finish-error">
              <p id="rfFinishError" class="rf-error" role="alert" :hidden="!state.error">
                {{ state.error ?? "" }}
              </p>
              <button
                v-if="state.error"
                type="button"
                class="rf-link"
                id="rfCommitRetry"
                data-action="confirm"
                @click="confirm"
              >
                Повторить
              </button>
            </div>
            <button
              type="button"
              class="rf-primary"
              id="rfConfirm"
              data-action="confirm"
              :disabled="!(hasShippingInfo && !state.saving)"
              @click="confirm"
              v-html="confirmLabel"
            ></button>
            <button
              type="button"
              class="rf-link"
              id="rfBackTracks"
              data-action="back"
              @click="back"
            >
              ← Вернуться к трекам
            </button>
          </template>
        </template>
      </section>
    </div>
  </dialog>
</template>
