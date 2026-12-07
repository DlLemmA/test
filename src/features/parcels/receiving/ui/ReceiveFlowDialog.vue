<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { toastState, type ToastType } from "@/core/state";
import { I, byn, kg, t } from "@/core/utils";
import { ITEM_FORMS, TRACK_FORMS } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { useReceivingFlow, type ReceivingStore } from "../useReceivingFlow";
import type { Scanner } from "../adapters/scanner";
// oxlint-disable-next-line import/no-unassigned-import
import "./receiveFlow.css";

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
const scanWeightEl = useTemplateRef<HTMLInputElement>("scanWeightEl");
const weightInputEl = useTemplateRef<HTMLInputElement>("weightInputEl");
const manualFormEl = useTemplateRef<HTMLFormElement>("manualFormEl");

const loaded = ref(false);
const lastCode = ref("");
const announcement = ref("");
const weightDraft = ref("");
/** Weight typed before the scan that opened the current ticket. */
const carriedWeight = ref<number | null>(null);
const inlineNotice = ref("");
const inlineNoticeType = ref<ToastType>("info");
let inlineNoticeTimer: number | undefined;

function showNotice(message: string, type: ToastType): void {
  inlineNotice.value = message;
  inlineNoticeType.value = type;
  if (inlineNoticeTimer !== undefined) window.clearTimeout(inlineNoticeTimer);
  inlineNoticeTimer = window.setTimeout(() => {
    inlineNotice.value = "";
    inlineNoticeTimer = undefined;
  }, 2800);
}

const flow = useReceivingFlow(props.parcelId, {
  store: props.store,
  scanner: props.scanner,
  notify: (message, type) => {
    toastState.add({ message, type });
    // The dialog lives in the top layer, so a fixed toast renders behind it.
    // Mirror every notification inside the dialog where the user can see it.
    showNotice(message, type);
  },
  video: () => videoEl.value,
  onScan(found, code) {
    lastCode.value = code;
    flashScan(found);
    playScanTone(found);
    announce(found ? `Трек ${code} найден` : `Трек ${code} не найден в посылке №${props.parcelId}`);
  },
  onFocus(target) {
    if (target === "error") {
      void nextTick(() => flowErrorEl.value?.focus());
      return;
    }
    // A weight typed while scanning belongs only to the ticket that opened.
    const carried = weightDraft.value;
    weightDraft.value = "";
    carriedWeight.value = carried ? Number(carried) : null;
    void nextTick(() => {
      if (carried) {
        ticketDraft.value = carried;
        // Leave focus alone: the keyboard would cover the confirmation. The
        // carried-weight notice tells the user the value is already applied.
        return;
      }
      weightInputEl.value?.focus();
      weightInputEl.value?.select();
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
  screen,
  cameraOn,
  error,
  hint,
  search,
  startScanning,
  startManual,
  back,
  scan,
  choose,
  ticket,
  nextSibling,
  skip,
  setLost,
  submitTicketWeight,
  submitManualWeights,
  clearTicketWeightError,
  clearManualWeightError,
  finish,
  confirm,
  toggleCamera,
  retry,
} = flow;

const ticketDraft = ref("");
watch(
  () => screen.value.activeUnit?.key,
  () => {
    ticketDraft.value =
      screen.value.currentWeight != null ? String(screen.value.currentWeight) : "";
  },
);

watch(
  () => state.value.step,
  (step) => {
    if (step !== "ticket") carriedWeight.value = null;
    if (step === "scanning") {
      // Keep the numeric keyboard ready for the next weight after a ticket is
      // saved, skipped or missed.
      scanWeightEl.value?.focus({ preventScroll: true });
      return;
    }
    if (step === "ticket" || step === "choose" || step === "unknown") return;
    // The manual list or a finished flow must not inherit a weight typed for
    // the scanner.
    weightDraft.value = "";
    if (document.activeElement === scanWeightEl.value) scanWeightEl.value?.blur();
  },
);

const title = computed(() => (loaded.value ? `Посылка №${state.value.parcel.id}` : "Загрузка…"));
/** A ticket can only be reached from a matched track, so the active unit proves it. */
const scanStatus = computed(() =>
  state.value.step === "ticket" && screen.value.activeUnit
    ? `Трек найден: ${screen.value.activeUnit.track}`
    : null,
);
const headerLabel = computed(() => (facts.value.isRescan ? "Завершить" : "Принять товары"));
/** Steps whose primary action is pinned to the bottom of the sheet. */
const footerStep = computed<"start" | "ticket" | "unknown" | "manual" | "finish" | null>(() => {
  const step = state.value.step;
  switch (step) {
    case "start":
    case "ticket":
    case "unknown":
    case "manual":
    case "finish":
      return step;
    default:
      return null;
  }
});
const startScanLabel = `${I.scan} Начать сканирование`;
const saveAllLabel = `${I.check} Сохранить веса`;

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

/** Keeps only digits so the draft matches the ticket weight input. */
function onWeightDraftInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  const digits = input.value.replace(/\D/gu, "");
  if (input.value !== digits) input.value = digits;
  weightDraft.value = digits;
}

/** The tap focuses the field synchronously, so iOS opens the keyboard. */
function onStartScanning(): void {
  scanWeightEl.value?.focus({ preventScroll: true });
  startScanning();
}

/** Back to scanning is another tap, so reopen the keyboard for the draft. */
function resetAndBack(): void {
  back();
  if (state.value.step === "scanning") {
    scanWeightEl.value?.focus({ preventScroll: true });
  }
}

function onWeightSubmit(event: Event): void {
  event.preventDefault();
  void submitTicketWeight(weightInputEl.value?.value ?? "").then(() => {
    if (screen.value.ticketWeightError) weightInputEl.value?.focus();
  });
}

function onWeightInput(): void {
  carriedWeight.value = null;
  clearTicketWeightError();
}

function onManualSubmit(event: Event): void {
  event.preventDefault();
  const rows = Array.from(
    manualFormEl.value?.querySelectorAll<HTMLInputElement>("[data-weight-key]") ?? [],
  ).map((input) => ({
    key: input.dataset.weightKey!,
    raw: input.value,
    disabled: input.disabled,
  }));
  void submitManualWeights(rows);
}

function onManualWeightInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  clearManualWeightError(input.dataset.weightKey!);
}

function onLostChange(event: Event, itemId: number): void {
  void setLost(itemId, (event.target as HTMLInputElement).checked);
}

onMounted(() => dialogEl.value?.showModal());
onUnmounted(() => {
  flow.close();
  if (flashTimer !== undefined) window.clearTimeout(flashTimer);
  if (inlineNoticeTimer !== undefined) window.clearTimeout(inlineNoticeTimer);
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
          <span id="rfProgress">{{ screen.progressText }}</span>
        </div>
        <button type="button" class="rf-top-action" id="rfHeaderDone" @click="finish">
          {{ headerLabel }}
        </button>
      </header>
      <div class="rf-progress-track" aria-hidden="true">
        <div id="rfProgressBar" :style="{ width: screen.progressWidth }"></div>
      </div>
      <div
        v-if="inlineNotice"
        id="rfInlineNotice"
        class="rf-inline-notice"
        :class="`rf-inline-notice--${inlineNoticeType}`"
        role="status"
      >
        {{ inlineNotice }}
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
      <div v-show="state.step === 'scanning'" class="rf-camera">
        <video id="rfVideo" ref="videoEl" muted playsinline autoplay></video>
        <div class="rf-reticle" aria-hidden="true"></div>
        <p class="rf-hint" id="rfHint">{{ hint }}</p>
        <div class="rf-last" id="rfLast" aria-hidden="true">{{ lastCode }}</div>
        <p class="visually-hidden" id="rfAnnouncement" aria-live="polite" aria-atomic="true">
          {{ announcement }}
        </p>
      </div>
      <!-- Lives outside the camera so the found / unknown tint survives the
           ticket opening and the camera being hidden. -->
      <div id="rfFlash" ref="flashEl" class="rf-flash" aria-hidden="true"></div>
      <section
        id="rfSheet"
        class="rf-sheet"
        :class="{ 'rf-sheet--scanning': state.step === 'scanning' }"
      >
        <div class="rf-sheet__scroll">
          <template v-if="loaded">
            <div class="rf-prescan" :class="{ 'rf-prescan--parked': state.step !== 'scanning' }">
              <label class="rf-weight-label" for="rfScanWeight">Вес трека, г</label>
              <input
                id="rfScanWeight"
                ref="scanWeightEl"
                class="rf-weight-input rf-prescan-input"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                enterkeyhint="done"
                autocomplete="off"
                :tabindex="state.step === 'scanning' ? undefined : -1"
                :value="weightDraft"
                @input="onWeightDraftInput"
              />
            </div>
            <template v-if="state.step === 'start'">
              <div class="rf-grab"></div>
              <h2 class="rf-title">Приёмка товаров</h2>
              <p class="rf-sub">
                {{ t(TRACK_FORMS, state.units.length) }} · {{ t(ITEM_FORMS, state.items.length) }}.
                Сканируйте по одному — вес вводится на карточке трека.
              </p>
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

            <template v-else-if="state.step === 'ticket' && screen.activeUnit && screen.activeItem">
              <div class="rf-grab"></div>
              <p v-if="scanStatus" id="rfScanStatus" class="rf-scan-status" role="status">
                <span class="rf-scan-status__icon" aria-hidden="true" v-html="I.check"></span>
                <span>{{ scanStatus }}</span>
              </p>
              <div class="rf-ticket-head">
                <span class="rf-pill">
                  Трек {{ screen.activeUnit.idx + 1 }} из {{ screen.itemUnitCount }}
                </span>
                <span class="rf-ticket-customer">{{ screen.activeCustomer }}</span>
              </div>
              <h2 class="rf-ticket-title">{{ screen.activeItem.name }}</h2>
              <div class="rf-track">{{ screen.activeUnit.track }}</div>
              <p
                v-if="carriedWeight !== null"
                id="rfCarriedWeight"
                class="rf-carried"
                role="status"
              >
                Вес {{ carriedWeight }} г перенесён из поля сканера. Проверьте и сохраните.
              </p>
              <div
                v-if="screen.siblings.length > 1"
                class="rf-siblings"
                role="group"
                aria-label="Треки этого товара"
              >
                <button
                  v-for="sibling in screen.siblings"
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
                  v-model="ticketDraft"
                  :aria-invalid="
                    screen.ticketWeightTouched
                      ? screen.ticketWeightError
                        ? 'true'
                        : 'false'
                      : undefined
                  "
                  @input="onWeightInput"
                />
                <p
                  id="rfWeightError"
                  class="rf-error"
                  role="alert"
                  :hidden="!screen.ticketWeightError"
                >
                  Введите вес — число от 0 граммов.
                </p>
              </form>
              <p class="rf-keyhint">Коснитесь поля — клавиатура откроется сразу.</p>
              <div class="rf-row">
                <label class="rf-lost-check rf-lost-check--button">
                  <input
                    type="checkbox"
                    class="pay-summary__input"
                    id="rfLost"
                    data-action="lost"
                    :name="`lost_${screen.activeItem.id}`"
                    @change="onLostChange($event, screen.activeItem.id)"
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
                v-if="screen.hasSibling"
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
                  v-for="choice in screen.choices"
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
                @click="resetAndBack"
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
                class="rf-secondary"
                id="rfUnknownRetry"
                data-action="back"
                @click="resetAndBack"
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
                <p v-if="!screen.manualItems.length" class="rf-sub">В этой посылке нет треков.</p>
                <div
                  v-for="item in screen.manualItems"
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
                      :aria-invalid="
                        screen.manualWeightTouched.has(unit.key)
                          ? screen.manualWeightInvalid.has(unit.key)
                            ? 'true'
                            : 'false'
                          : undefined
                      "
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
              </form>
              <button
                type="button"
                class="rf-link"
                id="rfBackScan"
                data-action="backToScan"
                @click="onStartScanning"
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
              <div v-if="!screen.hasShippingInfo" class="rf-warn">
                Вес посылки и доставка вводятся при отправке. Заполните их в редактировании посылки.
              </div>
              <button
                type="button"
                class="rf-link"
                id="rfBackTracks"
                data-action="back"
                @click="resetAndBack"
              >
                ← Вернуться к трекам
              </button>
            </template>
          </template>
        </div>
        <footer v-if="loaded && footerStep" class="rf-sheet__footer">
          <p
            v-if="footerStep === 'manual'"
            id="rfManualError"
            class="rf-error"
            role="alert"
            :hidden="!screen.manualError"
          >
            {{ screen.manualError }}
          </p>
          <div v-if="footerStep === 'finish' && state.error" class="rf-finish-error">
            <p id="rfFinishError" class="rf-error" role="alert">{{ state.error }}</p>
            <button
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
            v-if="footerStep === 'start'"
            type="button"
            class="rf-primary"
            id="rfStart"
            data-action="startScanning"
            autofocus
            @click="onStartScanning"
            v-html="startScanLabel"
          ></button>
          <button
            v-else-if="footerStep === 'ticket'"
            type="submit"
            form="rfWeightForm"
            class="rf-primary"
            id="rfSaveWeight"
            v-html="screen.saveWeightLabel"
          ></button>
          <button
            v-else-if="footerStep === 'unknown'"
            type="button"
            class="rf-primary"
            id="rfUnknownManual"
            data-action="startManual"
            @click="startManual"
          >
            Выбрать товар вручную
          </button>
          <button
            v-else-if="footerStep === 'manual'"
            type="submit"
            form="rfManualForm"
            class="rf-primary"
            id="rfSaveAll"
            v-html="saveAllLabel"
          ></button>
          <button
            v-else-if="footerStep === 'finish'"
            type="button"
            class="rf-primary"
            id="rfConfirm"
            data-action="confirm"
            :disabled="!(screen.hasShippingInfo && !state.saving)"
            @click="confirm"
            v-html="screen.confirmLabel"
          ></button>
        </footer>
      </section>
    </div>
  </dialog>
</template>
