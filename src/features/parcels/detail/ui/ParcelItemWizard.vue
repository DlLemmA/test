<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import type { Customer } from "@/features/customers/kernel/domain";
import { customerLabel } from "@/features/customers/kernel/presentation/CustomerPresentation";
import AppDrawer from "@/features/shared/ui/AppDrawer.vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import WizardSteps from "@/features/shared/ui/WizardSteps.vue";
import type { WizardStep } from "@/features/shared/ui/wizardSteps";
import type { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import {
  UNIT_OPTIONS,
  type UnitValue,
} from "@/features/parcels/kernel/presentation/ParcelPresentation";
import {
  itemMainDraft,
  itemSaveDraft,
  itemTracksFailure,
  itemWeightsFailure,
} from "@/features/parcels/kernel/presentation/detailFormDrafts";
import { pickerCaretHtml } from "@/features/shared/ui/pickerCaret";
import type { FormSaveResult, ItemFormSaveInput } from "../useParcelDetail";
import type { ItemFormStep } from "../model/ItemRowFacts";

const props = defineProps<{
  open: boolean;
  itemId: number | null;
  parcelStatus: Parcel["status"];
  initialStep: ItemFormStep;
  /** Item and customer options arrive ready from the detail controller. */
  loading: boolean;
  item: ParcelItem | null;
  customers: readonly Customer[];
  save(input: ItemFormSaveInput): Promise<FormSaveResult>;
}>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const form = useTemplateRef<HTMLFormElement>("form");
const trackInputs = useTemplateRef<HTMLInputElement[]>("trackInputs");
const errorEl = useTemplateRef<HTMLDivElement>("errorEl");

const item = computed(() => props.item);
const customers = computed(() => props.customers);
const isNew = computed(() => props.item === null);
const step = ref<ItemFormStep>("main");
const name = ref("");
const customerId = ref(0);
const priceCNY = ref("");
const priceBYN = ref("");
const quantity = ref("1");
const unit = ref<UnitValue>("pcs");
const tracks = ref<string[]>([""]);
const weights = ref<Record<string, string>>({});
const tracksCompleted = ref(false);
const saving = ref(false);
const error = ref("");
const fieldErrors = ref<Record<string, string>>({});

/** Tracks are entry data: editable while awaiting distribution or receipt. */
const canEditTracks = computed(
  () => !isNew.value && (props.parcelStatus === "draft" || props.parcelStatus === "shipped"),
);
const canViewTracks = computed(
  () => canEditTracks.value || (item.value?.trackNumbers.length ?? 0) > 0,
);
const canEditWeights = computed(() => !isNew.value && props.parcelStatus === "received");
const customerOptions = computed(() =>
  customers.value.map((customer) => ({
    value: customer.id,
    label: customerLabel(customer),
  })),
);
const weightRows = computed(() =>
  tracks.value
    .map((track) => track.trim())
    .filter(Boolean)
    .map((track, idx) => ({ track, idx })),
);
/** Every step stays visible; an unused track step is locked, a used one stays readable. */
const steps = computed<WizardStep[]>(() => {
  const trackTitle = !canViewTracks.value
    ? "Треки появятся после сохранения товара"
    : canEditTracks.value
      ? undefined
      : "Треки доступны только для просмотра";
  const weightTitle = isNew.value
    ? "Веса можно указать после сохранения товара"
    : canEditWeights.value
      ? undefined
      : "Веса доступны на этапе получения";
  return [
    { id: "main", label: "Товар" },
    { id: "tracks", label: "Треки", disabled: !canViewTracks.value, title: trackTitle },
    { id: "weights", label: "Веса", disabled: !canEditWeights.value, title: weightTitle },
  ];
});

function defaultStep(): ItemFormStep {
  if (isNew.value) return "main";
  if (props.initialStep === "tracks" && !canViewTracks.value) return "main";
  if (props.initialStep === "weights" && !canEditWeights.value) {
    return canViewTracks.value ? "tracks" : "main";
  }
  return props.initialStep;
}

watch(
  () => [props.open, props.loading] as const,
  ([open, loading]) => {
    if (!open || loading) return;
    const loaded = props.item;
    name.value = loaded?.name ?? "";
    customerId.value = loaded?.customerId ?? props.customers[0]?.id ?? 0;
    priceCNY.value = loaded ? String(loaded.priceCNY) : "";
    priceBYN.value = loaded ? String(loaded.priceBYN) : "";
    quantity.value = String(loaded?.quantity ?? 1);
    unit.value = loaded?.unit ?? "pcs";
    tracks.value = loaded?.trackNumbers.length ? [...loaded.trackNumbers] : [""];
    weights.value = Object.fromEntries(
      (loaded?.trackNumbers ?? []).map((track, idx) => [
        track,
        String(loaded?.weightsG[idx] ?? ""),
      ]),
    );
    tracksCompleted.value = loaded?.tracksCompleted ?? false;
    step.value = defaultStep();
    error.value = "";
    fieldErrors.value = {};
    void nextTick(focusStepPanel);
  },
  { immediate: true },
);

function focusStepPanel(): void {
  form.value
    ?.querySelector<HTMLElement>(
      `[data-panel="${step.value}"] input, [data-panel="${step.value}"] select, [data-panel="${step.value}"] button`,
    )
    ?.focus();
}

const mainDraftRaw = () => ({
  name: name.value,
  customerId: Number(customerId.value),
  priceCNY: priceCNY.value,
  priceBYN: priceBYN.value,
  quantity: quantity.value,
  unit: unit.value,
});
const tracksDraftRaw = () => ({
  canEditTracks: canEditTracks.value,
  tracksCompleted: tracksCompleted.value,
  tracks: tracks.value,
});
const weightsDraftRaw = () => ({ canEditWeights: canEditWeights.value, weights: weights.value });

const mainFieldIds: Record<string, string> = {
  name: "#itemName",
  customerId: "#itemCustomer",
  priceCNY: "#itemPriceCNY",
  priceBYN: "#itemPriceBYN",
  quantity: "#itemQuantity",
  unit: "#itemUnit",
};

function clearErrors(): void {
  error.value = "";
  fieldErrors.value = {};
}

function validateMain(): boolean {
  const draft = itemMainDraft(mainDraftRaw());
  if (draft.ok) return true;
  error.value = draft.message;
  fieldErrors.value = draft.fieldErrors;
  const selector = mainFieldIds[draft.fields[0] ?? ""] ?? '[data-panel="main"] input';
  form.value?.querySelector<HTMLElement>(selector)?.focus();
  return false;
}

function validateTracks(): boolean {
  const failure = itemTracksFailure(tracksDraftRaw());
  if (!failure) return true;
  error.value = failure.message;
  fieldErrors.value = failure.fieldErrors;
  const field = failure.fields[0] ?? "";
  const index = Number(field.slice("tracks.".length));
  trackInputs.value?.[index]?.focus();
  return false;
}

function validateWeights(): boolean {
  const failure = itemWeightsFailure(weightsDraftRaw());
  if (!failure) return true;
  error.value = failure.message;
  fieldErrors.value = failure.fieldErrors;
  const field = failure.fields[0] ?? "";
  const track = field.startsWith("weights.") ? field.slice("weights.".length) : "";
  form.value
    ?.querySelector<HTMLElement>(`[data-panel="weights"] [data-track="${track}"] input`)
    ?.focus();
  return false;
}

function validate(): boolean {
  clearErrors();
  return validateMain() && validateTracks() && validateWeights();
}

function goTo(next: ItemFormStep): void {
  if (next === "tracks" && !canViewTracks.value) return;
  if (next === "weights" && !canEditWeights.value) return;
  clearErrors();
  if (next !== "main" && !validateMain()) return;
  if (next === "weights" && !validateTracks()) return;
  step.value = next;
  void nextTick(focusStepPanel);
}

function navigateStep(id: string): void {
  goTo(id as ItemFormStep);
}

function addTrackRow(): void {
  tracks.value.push("");
  void nextTick(() => trackInputs.value?.at(-1)?.focus());
}

function removeTrackRow(index: number): void {
  if (tracks.value.length > 1) tracks.value.splice(index, 1);
  else tracks.value[index] = "";
}

function onTracksInput(): void {
  clearErrors();
}

function onCompleteChange(): void {
  clearErrors();
  validateTracks();
}

async function submit(): Promise<void> {
  if (saving.value || props.loading || !validate()) return;
  const draft = itemSaveDraft({
    ...mainDraftRaw(),
    ...tracksDraftRaw(),
    ...weightsDraftRaw(),
    itemId: isNew.value ? null : item.value!.id,
    existingTracks: item.value?.trackNumbers ?? [],
  });
  if (!draft.ok) {
    error.value = draft.message;
    return;
  }

  saving.value = true;
  try {
    const result = await props.save(draft.value as ItemFormSaveInput);
    if (!result.ok) {
      error.value = result.message;
      void nextTick(() => errorEl.value?.focus());
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppDrawer
    :open="open"
    :title="isNew ? 'Новый товар' : 'Редактировать товар'"
    initial-focus="#itemName"
    @update:open="emit('update:open', $event)"
  >
    <form
      ref="form"
      id="itemForm"
      class="item-wizard"
      novalidate
      :aria-busy="loading || saving"
      @submit.prevent="submit"
      @input="clearErrors"
    >
      <div v-if="error" ref="errorEl" class="inline-error" role="alert" tabindex="-1">
        <span>{{ error }}</span>
        <button type="button" class="text-btn" @click="submit">Повторить</button>
      </div>
      <WizardSteps
        v-if="steps.length > 1"
        :steps="steps"
        :current="step"
        label="Шаги редактирования товара"
        @navigate="navigateStep"
      />

      <div
        class="item-wizard__panel grid grid-cols-2 gap-3"
        data-panel="main"
        :hidden="step !== 'main'"
      >
        <div class="field col-span-2">
          <label for="itemName">Название *</label>
          <input
            id="itemName"
            v-model="name"
            name="name"
            :aria-invalid="fieldErrors.name ? 'true' : undefined"
            required
            data-wizard-autofocus
            autocomplete="off"
            autocorrect="off"
            autocapitalize="sentences"
            spellcheck="false"
            enterkeyhint="next"
          />
        </div>
        <div class="field col-span-2">
          <label for="itemCustomer">Заказчик *</label>
          <div class="picker">
            <select
              id="itemCustomer"
              v-model.number="customerId"
              class="picker__control"
              name="customer_id"
              :aria-invalid="fieldErrors.customerId ? 'true' : undefined"
              required
            >
              <option v-for="option in customerOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
            <span v-html="pickerCaretHtml" />
          </div>
        </div>
        <div class="field">
          <label for="itemPriceCNY">Цена за всю позицию (CNY) *</label>
          <input
            id="itemPriceCNY"
            v-model="priceCNY"
            name="priceCNY"
            :aria-invalid="fieldErrors.priceCNY ? 'true' : undefined"
            type="number"
            inputmode="decimal"
            step="0.01"
            min="0.01"
            required
            autocomplete="off"
            enterkeyhint="next"
          />
        </div>
        <div class="field">
          <label for="itemPriceBYN">Цена за всю позицию (BYN) *</label>
          <input
            id="itemPriceBYN"
            v-model="priceBYN"
            name="priceBYN"
            :aria-invalid="fieldErrors.priceBYN ? 'true' : undefined"
            type="number"
            inputmode="decimal"
            step="0.01"
            min="0.01"
            required
            autocomplete="off"
            enterkeyhint="next"
          />
        </div>
        <div class="field">
          <label for="itemQuantity">Количество *</label>
          <input
            id="itemQuantity"
            v-model="quantity"
            name="quantity"
            :aria-invalid="fieldErrors.quantity ? 'true' : undefined"
            type="number"
            inputmode="numeric"
            step="1"
            min="1"
            required
            autocomplete="off"
            enterkeyhint="next"
          />
        </div>
        <div class="field">
          <label for="itemUnit">Единица</label>
          <div class="picker">
            <select
              id="itemUnit"
              v-model="unit"
              class="picker__control"
              name="unit"
              :aria-invalid="fieldErrors.unit ? 'true' : undefined"
            >
              <option v-for="option in UNIT_OPTIONS" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
            <span v-html="pickerCaretHtml" />
          </div>
        </div>
        <div class="item-wizard__actions col-span-2">
          <button
            v-if="!isNew"
            type="button"
            class="btn-secondary"
            data-goto="tracks"
            :disabled="!canViewTracks"
            enterkeyhint="next"
            @click="goTo('tracks')"
          >
            {{ canEditTracks ? "Далее: треки" : "Посмотреть треки" }}
          </button>
          <button
            v-if="!isNew"
            type="button"
            class="btn-secondary"
            data-goto="weights"
            :disabled="!canEditWeights"
            enterkeyhint="next"
            @click="goTo('weights')"
          >
            Далее: веса
          </button>
          <button
            type="submit"
            class="btn-primary"
            enterkeyhint="done"
            :disabled="loading || saving"
          >
            {{ saving ? "Сохраняем…" : isNew ? "Добавить" : "Сохранить" }}
          </button>
        </div>
      </div>

      <div
        class="item-wizard__panel"
        :class="{ 'is-locked': !canEditTracks }"
        data-panel="tracks"
        :hidden="step !== 'tracks'"
      >
        <p class="item-wizard__context"><span>Товар</span> <b>{{ name }}</b></p>
        <fieldset class="item-wizard__tracks" :disabled="!canEditTracks">
          <legend>Трек-номера</legend>
          <div class="grid gap-2" data-track-rows @input="onTracksInput">
            <div v-for="(track, idx) in tracks" :key="idx" class="item-track-row" data-track-row>
              <div class="field">
                <label :for="`itemTrack${idx}`" data-track-label>Трек {{ idx + 1 }}</label>
                <input
                  :id="`itemTrack${idx}`"
                  ref="trackInputs"
                  v-model="tracks[idx]"
                  name="track"
                  :aria-invalid="fieldErrors[`tracks.${idx}`] ? 'true' : undefined"
                  :placeholder="`Трек ${idx + 1}`"
                  autocomplete="off"
                  autocapitalize="none"
                  autocorrect="off"
                  spellcheck="false"
                />
              </div>
              <button
                type="button"
                class="track-remove"
                data-remove-track
                :hidden="tracks.length === 1"
                :disabled="!canEditTracks"
                @click="removeTrackRow(idx)"
              >
                <span class="sr-only" data-remove-label>Удалить трек {{ idx + 1 }}</span>
                <AppIcon name="x" />
              </button>
            </div>
          </div>
          <button
            type="button"
            class="text-btn"
            data-add-track-row
            :disabled="!canEditTracks"
            @click="addTrackRow"
          >
            <AppIcon name="plus" /> Добавить трек
          </button>
        </fieldset>
        <label class="pay-summary item-wizard__complete" :class="{ 'is-locked': !canEditTracks }">
          <input
            v-model="tracksCompleted"
            type="checkbox"
            class="pay-summary__input"
            name="tracksCompleted"
            :disabled="!canEditTracks"
            @change="onCompleteChange"
          />
          <span class="pay-summary__body">
            <span class="pay-summary__label">Треки заполнены</span>
          </span>
        </label>
        <div class="item-wizard__actions">
          <button type="button" class="text-btn" data-goto="main" @click="goTo('main')">
            Назад
          </button>
          <button
            type="submit"
            class="btn-primary"
            enterkeyhint="done"
            :disabled="loading || saving"
          >
            {{ saving ? "Сохраняем…" : "Сохранить" }}
          </button>
        </div>
      </div>

      <div
        class="item-wizard__panel"
        :class="{ 'is-locked': !canEditWeights }"
        data-panel="weights"
        :hidden="step !== 'weights'"
      >
        <p class="item-wizard__context"><span>Товар</span> <b>{{ name }}</b></p>
        <fieldset class="item-wizard__weights" :disabled="!canEditWeights">
          <legend>Веса треков</legend>
          <div class="grid gap-2" data-weight-rows>
            <div v-if="weightRows.length === 0" class="empty">Сначала добавьте трек-номера</div>
            <div
              v-for="row in weightRows"
              :key="row.track"
              class="weight-row"
              data-weight-row
              :data-track="row.track"
            >
              <span class="weight-row__code">{{ row.idx + 1 }}. {{ row.track }}</span>
              <div class="field">
                <label :for="`itemWeight${row.idx}`">Вес {{ row.idx + 1 }}, г</label>
                <input
                  :id="`itemWeight${row.idx}`"
                  v-model="weights[row.track]"
                  name="weight"
                  :aria-invalid="fieldErrors[`weights.${row.track}`] ? 'true' : undefined"
                  type="number"
                  min="0"
                  step="1"
                  inputmode="numeric"
                  placeholder="г"
                />
              </div>
            </div>
          </div>
        </fieldset>
        <div class="item-wizard__actions">
          <button type="button" class="text-btn" data-goto="main" @click="goTo('main')">
            Назад
          </button>
          <button
            type="submit"
            class="btn-primary"
            enterkeyhint="done"
            :disabled="loading || saving"
          >
            {{ saving ? "Сохраняем…" : "Сохранить" }}
          </button>
        </div>
      </div>
    </form>
  </AppDrawer>
</template>

<style scoped>
/* Item wizard — track and weight entry stay in the ledger line language */
.item-track-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--space-2);
}
.track-remove {
  display: grid;
  place-items: center;
  inline-size: 32px;
  block-size: 40px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
}
.track-remove[hidden] {
  display: none;
}
.item-wizard__tracks {
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.item-wizard__tracks legend {
  padding: 0 0 var(--space-1-5);
  color: var(--color-ink-soft);
  font-size: 12px;
  font-weight: 650;
}
.item-wizard__tracks .text-btn {
  min-block-size: 32px;
  padding-inline: var(--space-0-5);
  background: transparent;
  color: var(--color-accent-strong);
  font-size: 12px;
}
/* .pay-summary's global margin has always won here, so this label keeps 0. */
.item-wizard__weights {
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.item-wizard__weights legend {
  padding: 0 0 var(--space-1-5);
  color: var(--color-ink-soft);
  font-size: 12px;
  font-weight: 650;
}
.weight-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(96px, 0.7fr);
  align-items: end;
  gap: var(--space-2);
  padding-block: var(--space-2);
  border-bottom: 1px solid var(--color-line);
}
.weight-row__code {
  overflow-wrap: anywhere;
  color: var(--color-ink-soft);
  font-family: var(--font-mono);
  font-size: 12px;
}
.item-wizard__panel {
  padding-top: var(--space-3-5);
}
.item-wizard__panel.is-locked .item-wizard__context b {
  color: var(--color-muted);
}
.item-wizard__tracks:disabled,
.item-wizard__weights:disabled {
  opacity: 0.6;
}
.item-wizard__tracks:disabled input,
.item-wizard__weights:disabled input,
.item-wizard__complete.is-locked {
  background: var(--color-paper);
  cursor: not-allowed;
  opacity: 0.6;
}
.item-wizard__context {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1-5);
  margin: 0 0 var(--space-2-5);
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--color-line);
  color: var(--color-ink);
  font-size: 12px;
}
.item-wizard__context span {
  color: var(--color-muted);
}
.item-wizard__context b {
  font-weight: 650;
  overflow-wrap: anywhere;
}
.item-wizard__panel[hidden] {
  display: none;
}
.item-wizard__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  flex-wrap: wrap;
  margin-top: var(--space-3-5);
}
.item-wizard__actions .text-btn {
  min-block-size: 36px;
  padding-inline: var(--space-2);
  background: transparent;
  color: var(--color-muted);
}
/* Keep the coarse-pointer overrides after the base rules so they still win. */
@media (pointer: coarse) {
  .item-wizard__actions .text-btn,
  .item-wizard__tracks .text-btn,
  .track-remove {
    min-block-size: 44px;
  }
  .track-remove {
    inline-size: 44px;
  }
}
</style>
