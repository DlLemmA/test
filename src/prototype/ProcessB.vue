<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import { ChevronLeft } from "@lucide/vue";
import ConfirmSheet from "./ConfirmSheet.vue";
import ProcessDonePanel from "./ProcessDonePanel.vue";
import { pieces, statusLabel } from "./data";
import {
  back,
  customerById,
  itemsOfParcel,
  parcelById,
  saveWeightsBatch,
} from "./store";

const props = defineProps<{ id: number }>();

type WeightUnit = {
  key: string;
  itemId: number;
  index: number;
  track: string;
  name: string;
  customerName: string;
  unitPos: number;
  qty: number;
  saved: number | undefined;
};

const parcel = computed(() => parcelById(props.id));

const units = computed<WeightUnit[]>(() => {
  const result: WeightUnit[] = [];
  for (const item of itemsOfParcel(props.id)) {
    for (let index = 0; index < item.quantity; index++) {
      result.push({
        key: `${item.id}:${index}`,
        itemId: item.id,
        index,
        track: item.trackNumbers[index] ?? "",
        name: item.name,
        customerName: customerById(item.customerId)?.name ?? "",
        unitPos: index + 1,
        qty: item.quantity,
        saved: item.weightsG[index],
      });
    }
  }
  return result;
});

const done = computed(
  () => units.value.length > 0 && units.value.every((unit) => unit.saved !== undefined),
);

const values = reactive<Record<string, string>>({});
const baseline = reactive<Record<string, string>>({});
const errors = reactive<Record<string, string>>({});
const formError = ref("");
const leaveOpen = ref(false);

function storedValue(unit: WeightUnit): string {
  return unit.saved !== undefined ? String(unit.saved) : "";
}

for (const unit of units.value) {
  const stored = storedValue(unit);
  values[unit.key] = stored;
  baseline[unit.key] = stored;
}

watch(done, (isDone) => {
  if (isDone) return;
  for (const unit of units.value) {
    const stored = storedValue(unit);
    values[unit.key] = stored;
    baseline[unit.key] = stored;
    errors[unit.key] = "";
  }
  formError.value = "";
});

const filledCount = computed(
  () => units.value.filter((unit) => (values[unit.key] ?? "").trim().length > 0).length,
);
const total = computed(() => units.value.length);
const progress = computed(() =>
  total.value ? Math.round((filledCount.value / total.value) * 100) : 0,
);
const dirty = computed(() =>
  units.value.some((unit) => (values[unit.key] ?? "").trim() !== (baseline[unit.key] ?? "")),
);

function onInput(key: string, event: Event): void {
  const target = event.target as HTMLInputElement;
  const digits = target.value.replace(/\D/g, "").slice(0, 6);
  target.value = digits;
  values[key] = digits;
  if (errors[key]) errors[key] = "";
  formError.value = "";
}

function requestBack(): void {
  if (done.value || !dirty.value) back();
  else leaveOpen.value = true;
}

function discardAndLeave(): void {
  leaveOpen.value = false;
  back();
}

function submit(): void {
  let firstInvalid: string | null = null;
  let missing = 0;
  for (const unit of units.value) {
    const raw = (values[unit.key] ?? "").trim();
    if (!raw) {
      errors[unit.key] = "Введите вес или 0";
      missing += 1;
      firstInvalid = firstInvalid ?? `pb-${unit.key}`;
    } else {
      errors[unit.key] = "";
    }
  }
  if (firstInvalid) {
    formError.value = `Заполните вес для всех треков: осталось ${missing}`;
    void nextTick(() => document.getElementById(firstInvalid)?.focus());
    return;
  }
  formError.value = "";
  saveWeightsBatch(
    props.id,
    units.value.map((unit) => ({
      itemId: unit.itemId,
      index: unit.index,
      weightG: Number(values[unit.key]),
    })),
  );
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

    <ProcessDonePanel v-if="done" :id="id" />

    <div v-else class="scroll-area">
      <div class="page-gutter with-footer">
        <div class="task-header">
          <div class="status-line">
            <span class="status-dot warn" aria-hidden="true"></span>
            <span>
              Посылка №{{ id }} · {{ parcel ? statusLabel(parcel.status) : "" }} ·
              {{ parcel?.weightG ? `вес ${parcel.weightG} г` : "взвешивание" }}
            </span>
          </div>
          <h1 class="task-title mt-2">Веса треков</h1>
          <p class="task-sub">
            Впишите вес каждого трека и сохраните одной кнопкой. Если трек не взвешивали,
            укажите 0.
          </p>
          <div
            class="progress-track"
            role="progressbar"
            aria-label="Заполнено весов"
            aria-valuemin="0"
            :aria-valuemax="total"
            :aria-valuenow="filledCount"
          >
            <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
          </div>
          <div class="progress-caption">
            <span>Заполнено {{ filledCount }} из {{ total }}</span>
            <span>{{ filledCount === total ? "Готово" : `Осталось ${total - filledCount}` }}</span>
          </div>
        </div>

        <p v-if="formError" class="field-error mb-3" role="alert">{{ formError }}</p>

        <div class="group">
          <div v-for="(unit, index) in units" :key="unit.key" class="pb-row">
            <div class="pb-info">
              <div class="pb-name-row">
                <span class="unit-badge" aria-hidden="true">{{ index + 1 }}</span>
                <span class="pb-name">{{ unit.name }}</span>
              </div>
              <div class="pb-track mono">{{ unit.track || "Без трека" }}</div>
              <div class="caption">{{ unit.customerName }} · {{ unit.qty }} шт</div>
            </div>
            <div class="pb-weight-wrap">
              <label class="sr-only" :for="`pb-${unit.key}`">
                Вес трека {{ index + 1 }} из {{ total }}: {{ unit.name }}, {{ unit.customerName }}
              </label>
              <div class="pb-weight" :class="{ invalid: errors[unit.key] }">
                <input
                  :id="`pb-${unit.key}`"
                  :value="values[unit.key]"
                  type="text"
                  inputmode="numeric"
                  autocomplete="off"
                  placeholder="0"
                  :aria-invalid="errors[unit.key] ? 'true' : undefined"
                  @input="onInput(unit.key, $event)"
                />
                <span class="pb-unit" aria-hidden="true">г</span>
              </div>
              <p v-if="errors[unit.key]" class="field-error" role="alert">
                {{ errors[unit.key] }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <footer v-if="done" class="task-footer">
      <button type="button" class="btn btn-primary" @click="back">К посылке</button>
    </footer>
    <footer v-else class="task-footer">
      <button type="button" class="btn btn-primary" @click="submit">Сохранить веса</button>
    </footer>

    <ConfirmSheet
      :open="leaveOpen"
      title="Закрыть без сохранения?"
      message="Введённые веса не сохранятся."
      confirm-label="Закрыть"
      cancel-label="Продолжить"
      destructive
      @confirm="discardAndLeave"
      @cancel="leaveOpen = false"
    />
  </div>
</template>

<style scoped>
.mb-3 {
  margin-bottom: var(--sp-3);
}
.pb-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
}
.pb-row + .pb-row {
  border-top: 1px solid var(--sep);
}
.pb-info {
  flex: 1;
  min-width: 0;
}
.pb-name-row {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}
.pb-name {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
  min-width: 0;
}
.pb-track {
  margin-top: var(--sp-2);
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  overflow-wrap: anywhere;
}
.pb-info .caption {
  margin-top: var(--sp-1);
}
.pb-weight-wrap {
  flex: 0 0 108px;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.pb-weight {
  display: flex;
  align-items: center;
  gap: var(--sp-1);
  height: 50px;
  padding: 0 var(--sp-3);
  border: 1px solid var(--sep-strong);
  border-radius: 12px;
  background: var(--surface);
  transition:
    border-color 150ms ease,
    box-shadow 150ms ease;
}
.pb-weight:focus-within {
  border-color: var(--tint);
  box-shadow: 0 0 0 3px var(--tint-soft);
}
.pb-weight.invalid {
  border-color: var(--danger);
  box-shadow: 0 0 0 3px var(--danger-soft);
}
.pb-weight input {
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  text-align: right;
  font-family: var(--mono);
  font-size: 17px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}
.pb-weight input::placeholder {
  color: var(--text-3);
  font-weight: 400;
}
.pb-unit {
  flex: none;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-2);
}
.pb-weight-wrap .field-error {
  font-size: 12px;
}
</style>
