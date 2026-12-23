<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { t } from "@/core/utils";
import ScreenNavBar from "@/app/ScreenNavBar.vue";
import { TRACK_FORMS } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ScreenState from "@/features/shared/ui/ScreenState.vue";
import { processFlowScanner, processFlowStore } from "../ProcessFlow";
import { weightDraft } from "../model/weightDraft";
import { useReceivingFlow } from "../useReceivingFlow";
import TrackCombobox from "./TrackCombobox.vue";
import { createScanAudio } from "./scanAudio";

const route = useRoute();
const parcelId = Number(route.params.parcelId);
const scanner = processFlowScanner();

const phase = ref<"loading" | "ready" | "error">("loading");
const notice = ref("");
const noticeType = ref<"success" | "info" | "warn" | "error">("info");
const announcement = ref("");
const lastCode = ref("");
const flashKind = ref<"found" | "unknown" | null>(null);
const flashSeq = ref(0);
const ticketDraft = ref("");
const weightError = ref("");
const videoEl = useTemplateRef<HTMLVideoElement>("videoEl");
const flowErrorEl = useTemplateRef<HTMLElement>("flowErrorEl");
const weightInputEl = useTemplateRef<HTMLInputElement>("weightInputEl");
const trackComboboxEl = useTemplateRef<InstanceType<typeof TrackCombobox>>("trackComboboxEl");
const scanAudio = createScanAudio();
let noticeTimer: number | undefined;
let flashTimer: number | undefined;

const FLASH_MS = 320;

function showNotice(message: string, type: typeof noticeType.value): void {
  notice.value = message;
  noticeType.value = type;
  if (noticeTimer !== undefined) window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    notice.value = "";
    noticeTimer = undefined;
  }, 2800);
}

function flashScan(found: boolean): void {
  flashKind.value = found ? "found" : "unknown";
  // Re-keying the node restarts the CSS animation for a rapid second scan.
  flashSeq.value += 1;
  if (flashTimer !== undefined) window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    flashKind.value = null;
    flashTimer = undefined;
  }, FLASH_MS);
}

function primeAudio(): void {
  scanAudio.prime();
}

const flow = useReceivingFlow(parcelId, {
  store: processFlowStore,
  scanner,
  notify: (message, type) => showNotice(message, type),
  video: () => videoEl.value,
  onScan(found, code) {
    lastCode.value = code;
    flashScan(found);
    scanAudio.play(found);
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(found ? 35 : [40, 50, 40]);
    }
    announcement.value = found
      ? `Трек ${code} найден`
      : `Трек ${code} не найден в посылке №${parcelId}`;
    if (!found) {
      showNotice(`Трек ${code} не найден в посылке №${parcelId}`, "warn");
    }
  },
  onWeightFocus() {
    void nextTick(() => {
      weightInputEl.value?.focus();
      weightInputEl.value?.select();
    });
  },
  onErrorFocus() {
    void nextTick(() => flowErrorEl.value?.focus());
  },
});

const {
  state,
  facts,
  screen,
  cameraOn,
  cameraWanted,
  torchAvailable,
  torchOn,
  error,
  hint,
  startScanning,
  back,
  scan,
  weight,
  setLost,
  choose,
  ticket,
  nextSibling,
  toggleCamera,
  toggleTorch,
  retry,
  close,
} = flow;

onMounted(() => {
  void flow.ready
    .then(async () => {
      phase.value = "ready";
      // The flow asks for the video element as soon as scanning starts, so the
      // camera section has to be in the DOM first.
      await nextTick();
      startScanning();
    })
    .catch((err: unknown) => {
      console.error(err);
      phase.value = "error";
    });
});

onUnmounted(() => {
  close();
  scanAudio.close();
  if (noticeTimer !== undefined) window.clearTimeout(noticeTimer);
  if (flashTimer !== undefined) window.clearTimeout(flashTimer);
});

const title = computed(() => {
  const parcel = state.value.parcel;
  return parcel.name || `Посылка №${parcel.id}`;
});

const remainingText = computed(() => {
  if (facts.value.remaining === 0) return "Все треки обработаны";
  return `Осталось ${t(TRACK_FORMS, facts.value.remaining)}`;
});

const saveLabel = computed(() =>
  screen.value.currentWeight != null ? "Перезаписать вес" : "Сохранить вес",
);

const manualHint = computed(() => {
  if (error.value) return "Введите номер с этикетки или выберите товар из списка.";
  if (hint.value === "Сканируйте трек-номер") return "Выберите трек из списка или введите номер.";
  return hint.value;
});

const cameraHint = computed(() => {
  if (cameraOn.value) return hint.value;
  if (error.value) return hint.value;
  return cameraWanted.value ? "Включаем камеру…" : "Камера выключена";
});

const activeMatchedUnits = computed(() => {
  const active = screen.value.activeUnit;
  if (!active) return 0;
  return state.value.units.filter((unit) => unit.norm === active.norm).length;
});

watch([() => state.value.step, cameraOn], ([step, cameraActive], previous) => {
  if (previous?.[0] !== step) weightError.value = "";
  if (phase.value !== "ready") return;
  // Keep the manual field focused only when the camera is off; focusing it
  // while the viewfinder is running raises iOS' keyboard over the camera.
  if (step === "scanning" && !cameraActive) {
    void nextTick(() => {
      if (phase.value === "ready" && state.value.step === "scanning" && !cameraOn.value) {
        trackComboboxEl.value?.focus();
      }
    });
  }
});

watch(
  () => screen.value.activeUnit?.key,
  () => {
    ticketDraft.value =
      screen.value.currentWeight != null ? String(screen.value.currentWeight) : "";
    weightError.value = "";
  },
);

function onWeightInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  const digits = input.value.replace(/\D/gu, "");
  if (input.value !== digits) input.value = digits;
  ticketDraft.value = digits;
  weightError.value = "";
}

async function save(grams: number): Promise<void> {
  const activeKey = state.value.activeKey;
  if (!activeKey) return;
  weightError.value = "";
  await weight(activeKey, grams);
}

async function saveWeight(): Promise<void> {
  const draft = weightDraft(ticketDraft.value);
  if (!draft.ok) {
    weightError.value = draft.message;
    weightInputEl.value?.focus();
    return;
  }
  await save(draft.value);
}

function skip(): void {
  void save(0);
}

function onTrackPick(option: { track: string }): void {
  scan(option.track);
}

function onTrackSubmit(query: string): void {
  scan(query);
}

function onLostChange(event: Event): void {
  const item = screen.value.activeItem;
  if (!item) return;
  void setLost(item.id, (event.target as HTMLInputElement).checked);
}

function backToSearch(): void {
  back();
  void nextTick(() => {
    if (!cameraOn.value) trackComboboxEl.value?.focus();
  });
}

function reload(): void {
  window.location.reload();
}
</script>

<template>
  <div class="page page-parcel-process" @pointerdown="primeAudio" @keydown="primeAudio">
    <ScreenNavBar
      title="Посылка"
      back-label="К посылке"
      :back-to="{ name: 'parcel', params: { parcelId: String(parcelId) } }"
      back-id="backToParcel"
    >
      <template v-if="phase === 'ready'" #trailing>
        <span class="process-topbar__progress">{{ screen.progressText }}</span>
      </template>
    </ScreenNavBar>
    <ScreenState
      v-if="phase === 'loading'"
      kind="loading"
      skeleton="form"
      title="Загружаем посылку…"
    />
    <ScreenState
      v-else-if="phase === 'error'"
      kind="error"
      message="Не удалось загрузить посылку. Проверьте соединение и попробуйте ещё раз."
      action-label="Повторить"
      @action="reload()"
    />
    <template v-else>
      <header class="process-head">
        <h1>{{ title }}</h1>
        <p>{{ remainingText }}</p>
      </header>
      <div
        class="process-progress"
        role="progressbar"
        aria-label="Обработано треков"
        :aria-valuenow="facts.units - facts.remaining"
        :aria-valuemin="0"
        :aria-valuemax="facts.units"
      >
        <span :style="{ width: screen.progressWidth }"></span>
      </div>

      <div v-if="notice" class="process-notice" :data-type="noticeType" role="status">
        {{ notice }}
      </div>
      <div
        v-if="error"
        id="processFlowError"
        ref="flowErrorEl"
        class="inline-error"
        role="alert"
        tabindex="-1"
      >
        <span>{{ error.message }}</span>
        <button type="button" class="text-btn" @click="retry()">{{ error.label }}</button>
      </div>
      <p class="visually-hidden" aria-live="polite" aria-atomic="true">{{ announcement }}</p>

      <section
        v-if="facts.remaining > 0"
        id="processCamera"
        v-show="state.step === 'scanning'"
        class="process-camera"
        :class="{ 'is-unavailable': Boolean(error) && !cameraOn }"
        aria-label="Сканер штрихкодов"
      >
        <video
          id="processVideo"
          ref="videoEl"
          class="process-camera__video"
          muted
          playsinline
          autoplay
        ></video>
        <div id="processReticle" class="process-reticle" aria-hidden="true"></div>
        <p id="processHint" class="process-camera__hint" role="status" aria-live="polite">
          {{ cameraHint }}
        </p>
        <div class="process-camera__bar">
          <span id="processLastCode" class="process-camera__last">{{ lastCode }}</span>
          <div class="process-camera__actions">
            <button
              v-if="torchAvailable"
              id="processTorch"
              type="button"
              class="process-camera__torch"
              :aria-pressed="torchOn"
              :aria-label="torchOn ? 'Выключить подсветку' : 'Включить подсветку'"
              @click="toggleTorch()"
            >
              <AppIcon name="flashlight" />
            </button>
            <button
              id="processToggleCamera"
              type="button"
              class="process-camera__toggle"
              @click="toggleCamera()"
            >
              <AppIcon :name="cameraOn ? 'stop' : 'camera'" />
              {{ cameraOn ? "Остановить камеру" : "Включить камеру" }}
            </button>
          </div>
        </div>
      </section>
      <div
        id="processFlash"
        :key="flashSeq"
        class="process-flash"
        :class="flashKind ? `is-${flashKind}` : ''"
        aria-hidden="true"
      ></div>

      <section v-if="facts.remaining === 0" class="section process-done">
        <h2>Все треки обработаны</h2>
        <p>Веса сохранены. Вернитесь к посылке, чтобы проверить итог.</p>
        <RouterLink
          class="btn-primary process-done__action"
          :to="{ name: 'parcel', params: { parcelId: String(parcelId) } }"
        >
          <AppIcon name="checkCircle" /> К посылке
        </RouterLink>
      </section>

      <template v-else>
        <section
          v-if="state.step === 'ticket' && screen.activeUnit && screen.activeItem"
          class="section process-ticket"
        >
          <div class="process-ticket__head">
            <span class="process-pill">
              Трек {{ screen.activeUnit.idx + 1 }} из {{ screen.itemUnitCount }}
            </span>
            <span class="process-customer">{{ screen.activeCustomer }}</span>
          </div>
          <h2>{{ screen.activeItem.name }}</h2>
          <div class="process-code">{{ screen.activeUnit.track }}</div>
          <p v-if="activeMatchedUnits > 1" class="process-split">
            Вес разделится на {{ activeMatchedUnits }} трека с этим номером.
          </p>

          <div
            v-if="screen.siblings.length > 1"
            class="process-siblings"
            role="group"
            aria-label="Треки этого товара"
          >
            <button
              v-for="sibling in screen.siblings"
              :key="sibling.key"
              type="button"
              class="process-chip"
              :class="sibling.cls"
              :aria-current="sibling.key === state.activeKey ? 'true' : undefined"
              @click="ticket(sibling.key)"
            >
              <span v-html="sibling.label"></span>
            </button>
          </div>

          <form id="processWeightForm" class="process-weight" @submit.prevent="saveWeight()">
            <label for="processWeight">Вес этого трека, г</label>
            <input
              id="processWeight"
              ref="weightInputEl"
              name="weight"
              class="process-weight__input"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              enterkeyhint="done"
              autocomplete="off"
              :aria-invalid="weightError ? 'true' : undefined"
              :value="ticketDraft"
              @input="onWeightInput"
            />
            <p v-if="weightError" class="field-error" role="alert">{{ weightError }}</p>
          </form>

          <div class="process-actions">
            <label class="process-lost">
              <input type="checkbox" :checked="screen.activeLost" @change="onLostChange" />
              <span>Потерян</span>
            </label>
            <button type="button" class="btn-secondary process-skip" @click="skip()">
              Пропустить (0 г)
            </button>
          </div>

          <div class="process-footer">
            <button
              v-if="screen.hasSibling"
              id="processNextSibling"
              type="button"
              class="btn-secondary process-next"
              @click="nextSibling()"
            >
              Следующий трек <AppIcon name="arrowRight" />
            </button>
            <button type="submit" form="processWeightForm" class="btn-primary process-save">
              <AppIcon name="check" /> {{ saveLabel }}
            </button>
          </div>
        </section>

        <section v-else-if="state.step === 'choose'" class="section process-step">
          <h2>Трек у нескольких товаров</h2>
          <p>
            Выберите товар для трека
            <b class="process-code process-code--inline">{{ state.code }}</b>.
          </p>
          <div class="process-choices">
            <button
              v-for="choice in screen.choices"
              :key="choice.key"
              type="button"
              class="process-choice"
              @click="choose(choice.key)"
            >
              <b>{{ choice.name }}</b>
              <span>{{ choice.detail }}</span>
            </button>
          </div>
          <button type="button" class="text-btn" @click="backToSearch()">
            <AppIcon name="chevronLeft" /> Другой трек
          </button>
        </section>

        <section v-else-if="state.step === 'unknown'" class="section process-step">
          <h2>Трек не найден</h2>
          <div class="process-code">{{ state.code }}</div>
          <p>Этого трека нет в посылке №{{ parcelId }}. Проверьте номер и попробуйте ещё раз.</p>
          <button type="button" class="btn-secondary" @click="backToSearch()">
            <AppIcon name="scan" /> Сканировать ещё
          </button>
        </section>

        <section v-else class="section process-search">
          <label class="process-label" for="processTrack">Трек-номер</label>
          <TrackCombobox
            ref="trackComboboxEl"
            input-id="processTrack"
            :options="screen.trackOptions"
            @select="onTrackPick"
            @submit="onTrackSubmit"
          />
          <p class="process-hint">{{ manualHint }}</p>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.page-parcel-process {
  gap: var(--space-2);
}
.process-head {
  padding: var(--space-1) 0 var(--space-2);
}
.process-topbar__progress {
  padding-inline-end: var(--space-2);
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  white-space: nowrap;
}
.process-head h1 {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: var(--tracking-tighter);
  text-wrap: balance;
}
.process-head p {
  margin: 4px 0 0;
  color: var(--color-muted);
  font-size: var(--text-sm);
}
.process-progress {
  block-size: 3px;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--color-line);
}
.process-progress span {
  display: block;
  block-size: 100%;
  border-radius: inherit;
  background: var(--color-accent);
  transition: width var(--motion-base) var(--ease-standard);
}
.process-camera {
  position: relative;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-lg);
  background: var(--color-night);
  color: var(--color-paper);
}
/* A failed or blocked camera collapses to a compact notice instead of keeping
   a dead 4:3 night frame between the error and the manual track field. */
.process-camera.is-unavailable {
  aspect-ratio: auto;
  border-color: var(--color-line-strong);
  background: var(--color-paper);
  color: var(--color-ink);
}
.process-camera.is-unavailable .process-camera__video,
.process-camera.is-unavailable .process-reticle {
  display: none;
}
.process-camera.is-unavailable .process-camera__hint {
  position: static;
  margin: 0;
  padding: var(--space-3) var(--space-3-5) var(--space-1);
  background: transparent;
  color: var(--color-muted);
  text-align: left;
}
.process-camera.is-unavailable .process-camera__bar {
  position: static;
  padding: var(--space-2) var(--space-3) var(--space-3);
}
.process-camera.is-unavailable .process-camera__toggle,
.process-camera.is-unavailable .process-camera__torch {
  border-color: var(--color-line-strong);
  background: var(--color-paper);
  color: var(--color-ink);
  backdrop-filter: none;
}
.process-camera__video {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
  /* Selfie view: the worker aims the phone at the parcel in front of them. */
  transform: scaleX(-1);
}
.process-reticle {
  --reticle-corner: 64px;
  position: absolute;
  inset-block-start: 50%;
  inset-inline-start: 50%;
  inline-size: min(76%, 280px);
  aspect-ratio: 4 / 3;
  border: 1px solid color-mix(in oklab, var(--color-paper) 30%, transparent);
  border-radius: var(--radius-md);
  box-shadow: inset 0 0 24px color-mix(in oklab, var(--color-accent) 12%, transparent);
  background:
    linear-gradient(var(--color-accent-wash) 0 0) 0 0 / var(--reticle-corner) 3px,
    linear-gradient(var(--color-accent-wash) 0 0) 0 0 / 3px var(--reticle-corner),
    linear-gradient(var(--color-accent-wash) 0 0) 100% 0 / var(--reticle-corner) 3px,
    linear-gradient(var(--color-accent-wash) 0 0) 100% 0 / 3px var(--reticle-corner),
    linear-gradient(var(--color-accent-wash) 0 0) 0 100% / var(--reticle-corner) 3px,
    linear-gradient(var(--color-accent-wash) 0 0) 0 100% / 3px var(--reticle-corner),
    linear-gradient(var(--color-accent-wash) 0 0) 100% 100% / var(--reticle-corner) 3px,
    linear-gradient(var(--color-accent-wash) 0 0) 100% 100% / 3px var(--reticle-corner);
  background-repeat: no-repeat;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.process-camera__hint {
  position: absolute;
  inset-block-start: var(--space-2);
  inset-inline: var(--space-4);
  margin: 0;
  padding: var(--space-1-5) var(--space-3);
  border-radius: var(--radius-md);
  background: color-mix(in oklab, var(--color-night) 74%, transparent);
  color: var(--color-paper);
  font-size: var(--text-sm);
  text-align: center;
  pointer-events: none;
}
.process-camera__bar {
  position: absolute;
  inset-inline: var(--space-2);
  inset-block-end: var(--space-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}
.process-camera__last {
  min-inline-size: 0;
  overflow: hidden;
  color: var(--color-accent-soft);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.process-camera__last:empty {
  display: none;
}
.process-camera__actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-2);
  margin-inline-start: auto;
}
.process-camera__toggle,
.process-camera__torch {
  display: inline-flex;
  flex: none;
  min-block-size: 44px;
  align-items: center;
  gap: var(--space-1-5);
  padding: var(--space-2) var(--space-3);
  border: 1px solid color-mix(in oklab, var(--color-paper) 40%, transparent);
  border-radius: var(--radius-pill);
  background: color-mix(in oklab, var(--color-night) 76%, transparent);
  color: var(--color-paper);
  font-size: var(--text-sm);
  font-weight: 600;
  backdrop-filter: blur(6px);
}
.process-camera__torch {
  inline-size: 44px;
  justify-content: center;
  padding: 0;
}
.process-camera__torch[aria-pressed="true"] {
  border-color: var(--color-accent-soft);
  background: color-mix(in oklab, var(--color-accent) 72%, var(--color-night));
}
.process-flash {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  opacity: 0;
  pointer-events: none;
}
.process-flash.is-found {
  background: radial-gradient(
    circle at 50% 38%,
    color-mix(in oklab, var(--color-positive) 46%, transparent),
    transparent 70%
  );
}
.process-flash.is-unknown {
  background: radial-gradient(
    circle at 50% 38%,
    color-mix(in oklab, var(--color-negative) 46%, transparent),
    transparent 70%
  );
}
.process-flash.is-found,
.process-flash.is-unknown {
  opacity: 0.85;
}
@keyframes process-scan-flash {
  0% {
    opacity: 0;
  }
  25% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .process-flash.is-found,
  .process-flash.is-unknown {
    animation: process-scan-flash var(--motion-flash) var(--ease-standard) both;
  }
}
.process-notice {
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-positive);
  color: var(--color-paper);
  font-size: var(--text-sm);
  font-weight: 600;
  text-align: center;
}
.process-notice[data-type="warn"] {
  background: var(--color-warning);
}
.process-notice[data-type="error"] {
  background: var(--color-negative);
}
.process-notice[data-type="info"] {
  background: var(--color-ink-soft);
}
.process-search,
.process-ticket,
.process-step,
.process-done {
  padding: var(--space-3);
}
.process-label,
.process-weight label {
  display: block;
  margin-block-end: var(--space-1-5);
  color: var(--color-muted);
  font-size: var(--text-sm);
  font-weight: 600;
}
.process-hint {
  margin: var(--space-2) 0 0;
  color: var(--color-muted);
  font-size: var(--text-xs);
}
.process-code {
  display: inline-block;
  margin: var(--space-1) 0 var(--space-2);
  color: var(--color-ink);
  font-family: var(--font-mono);
  font-size: var(--text-xl);
  font-weight: 700;
  letter-spacing: var(--tracking-tight);
  overflow-wrap: anywhere;
}
.process-code--inline {
  margin: 0;
  font-size: inherit;
}
.process-ticket__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-block-end: var(--space-1);
}
.process-pill {
  padding: 3px var(--space-2);
  border: 1px solid var(--color-accent-line);
  border-radius: var(--radius-pill);
  background: var(--color-accent-soft);
  color: var(--color-accent-strong);
  font-size: var(--text-xs);
  font-weight: 650;
}
.process-customer {
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-weight: 600;
}
.process-ticket h2,
.process-step h2,
.process-done h2 {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: var(--tracking-tight);
}
.process-step p,
.process-done p {
  margin: var(--space-1) 0 var(--space-3);
  color: var(--color-muted);
  font-size: var(--text-sm);
}
.process-split {
  margin: 0 0 var(--space-2);
  color: var(--color-muted);
  font-size: var(--text-xs);
}
.process-siblings {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5);
  margin-block-end: var(--space-3);
}
.process-chip {
  min-block-size: 44px;
  padding: var(--space-1-5) var(--space-2-5);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-pill);
  background: var(--color-paper);
  color: var(--color-ink-soft);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 600;
}
.process-chip.is-current {
  border-color: var(--color-accent);
  background: var(--color-accent-soft);
  color: var(--color-accent-strong);
}
.process-chip.is-done {
  color: var(--color-positive);
}
.process-weight__input {
  block-size: 64px;
  padding: 0 var(--space-3);
  border: 2px solid var(--color-line-strong);
  border-radius: var(--radius-xl);
  background: var(--color-paper);
  font-family: var(--font-mono);
  font-size: var(--text-3xl);
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  letter-spacing: var(--tracking-tight);
  text-align: center;
}
.process-weight__input[aria-invalid="true"] {
  border-color: var(--color-negative);
  background: var(--color-negative-wash);
}
.process-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-block-start: var(--space-3);
}
.process-lost {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-block-size: 44px;
  color: var(--color-ink-soft);
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
}
.process-lost input {
  inline-size: 20px;
  block-size: 20px;
  margin: 0;
  accent-color: var(--color-negative);
}
.process-skip,
.process-next {
  min-block-size: 44px;
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
}
.process-footer {
  position: sticky;
  inset-block-end: 0;
  display: flex;
  gap: var(--space-2);
  margin-block-start: var(--space-3);
  padding-block-start: var(--space-2);
  padding-block-end: env(safe-area-inset-bottom, 0px);
  background: linear-gradient(to bottom, transparent, var(--color-paper) var(--space-2));
}
.process-footer .btn-primary,
.process-footer .btn-secondary {
  min-block-size: 48px;
  align-items: center;
  justify-content: center;
  gap: var(--space-1-5);
  border-radius: var(--radius-lg);
  font-size: var(--text-base);
}
.process-next {
  flex: 0 0 auto;
  display: inline-flex;
}
.process-save {
  flex: 1 1 auto;
  display: inline-flex;
}
.process-choices {
  display: grid;
  gap: var(--space-1-5);
  margin-block-end: var(--space-2);
}
.process-choice {
  display: flex;
  min-block-size: 52px;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-md);
  background: var(--color-paper);
  color: var(--color-ink);
  text-align: start;
}
.process-choice b {
  font-size: var(--text-sm);
}
.process-choice span {
  color: var(--color-muted);
  font-size: var(--text-xs);
}
.process-done__action {
  display: inline-flex;
  min-block-size: 48px;
  align-items: center;
  gap: var(--space-1-5);
  padding: 0 var(--space-4);
  border-radius: var(--radius-lg);
  font-size: var(--text-base);
  font-weight: 600;
  text-decoration: none;
}
.process-hint:empty {
  display: none;
}
</style>
