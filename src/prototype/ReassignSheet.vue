<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from "vue";
import { ChevronDown } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import {
  customerById,
  db,
  parcelCustomers,
  reassignImpact,
  reassignParcelCustomer,
} from "./store";

const props = defineProps<{
  open: boolean;
  parcelId: number;
}>();

const emit = defineEmits<{ (e: "close"): void }>();

const titleId = useId();
const step = ref<"pick" | "confirm">("pick");
const sourceId = ref<number | null>(null);
const targetId = ref<number | null>(null);
const error = ref("");
const backButton = ref<HTMLButtonElement | null>(null);
const sourceSelect = ref<HTMLSelectElement | null>(null);

const sources = computed(() => parcelCustomers(props.parcelId));
const source = computed(() => (sourceId.value != null ? customerById(sourceId.value) : undefined));
const targets = computed(() => db.customers.filter((customer) => customer.id !== sourceId.value));
const target = computed(() => (targetId.value != null ? customerById(targetId.value) : undefined));
const impact = computed(() =>
  sourceId.value != null && targetId.value != null
    ? reassignImpact(props.parcelId, sourceId.value, targetId.value)
    : null,
);
const canTransfer = computed(() => targets.value.length > 0);

function pickFirstTarget(fromId: number | null): void {
  const others = db.customers.filter((customer) => customer.id !== fromId);
  const first = others.find((customer) => !customer.autoPaid) ?? others[0];
  targetId.value = first?.id ?? null;
}

watch(
  () => [props.open, props.parcelId] as const,
  ([open]) => {
    if (!open) return;
    step.value = "pick";
    error.value = "";
    const list = parcelCustomers(props.parcelId);
    sourceId.value = list[0]?.id ?? null;
    pickFirstTarget(sourceId.value);
  },
  { immediate: true },
);

watch(sourceId, (value, previous) => {
  if (!props.open || value === previous) return;
  error.value = "";
  pickFirstTarget(value);
});

watch(step, async (value) => {
  await nextTick();
  if (value === "confirm") backButton.value?.focus();
  else if (props.open) sourceSelect.value?.focus();
});

const infoText = computed(() => {
  const destination = target.value;
  const value = impact.value;
  if (!destination) return "";
  const autoLine = destination.autoPaid
    ? `У «${destination.name}» автооплата — переданные товары останутся оплаченными автоматически.`
    : "";
  if (value?.resetsPayments) {
    const resetLine =
      value.sourceAutoPaid && value.autoPaidToUnpaid
        ? `Товары «${value.fromName}» были оплачены автоматически — у «${value.toName}» они будут ждать оплаты.`
        : "Есть оплаченные товары или доставка. Перед передачей попросим подтверждение: затронутые оплаты сбросятся, действие можно отменить.";
    return autoLine ? `${autoLine} ${resetLine}` : resetLine;
  }
  if (autoLine) return autoLine;
  return "Оплаты не отмечены — передача пройдёт без сброса, её можно отменить сразу после.";
});

const confirmText = computed(() => {
  const value = impact.value;
  if (!value) return "";
  const lines: string[] = [];
  if (value.sourceAutoPaid && value.autoPaidToUnpaid) {
    lines.push(
      `Товары «${value.fromName}» были оплачены автоматически; после передачи у «${value.toName}» они будут ждать оплаты.`,
    );
  } else if (!value.sourceAutoPaid && value.paidMovedCount > 0) {
    const base = `У «${value.fromName}» оплачено ${value.paidMovedCount} из ${value.count} передаваемых товаров — при передаче их оплата будет сброшена`;
    lines.push(
      value.targetAutoPaid
        ? `${base}; у «${value.toName}» автооплата, поэтому товары останутся оплаченными автоматически.`
        : `${base}, у «${value.toName}» они будут ждать оплаты.`,
    );
  } else if (value.targetAutoPaid) {
    lines.push(
      `«${value.toName}» с автооплатой — товары останутся оплаченными автоматически.`,
    );
  }
  if (value.sourceShippingPaid) {
    lines.push(`Оплата доставки «${value.fromName}» будет сброшена — доля доставки пересчитается.`);
  }
  if (value.targetShippingPaid) {
    lines.push(
      `Оплата доставки «${value.toName}» будет сброшена — после передачи его доля изменится.`,
    );
  }
  lines.push("Остальные товары и заказчики не изменятся.");
  return lines.join(" ");
});

function submit(): void {
  if (sourceId.value == null || targetId.value == null) {
    error.value = "Выберите заказчика";
    return;
  }
  error.value = "";
  if (impact.value?.resetsPayments) {
    step.value = "confirm";
    return;
  }
  apply();
}

function apply(): void {
  if (sourceId.value == null || targetId.value == null) return;
  reassignParcelCustomer(props.parcelId, sourceId.value, targetId.value);
  emit("close");
}
</script>

<template>
  <AppSheet :open="open" :labelledby="titleId" @close="emit('close')">
    <template v-if="step === 'pick'">
      <h1 :id="titleId" class="sheet-title">Передать товары</h1>
      <p class="sheet-desc">
        Товары одного заказчика перейдут другому в этой посылке. Остальные заказчики не изменятся.
      </p>

      <div v-if="!canTransfer" class="stack gap-4 mt-4">
        <div class="info-box warn">
          <span>В посылке только один заказчик — передавать товары некому.</span>
        </div>
        <div class="sheet-actions" style="margin-top: 0">
          <button type="button" class="sheet-btn" autofocus @click="emit('close')">Закрыть</button>
        </div>
      </div>

      <form v-else class="stack gap-4 mt-4" novalidate @submit.prevent="submit">
        <div class="field">
          <label class="field-label" for="reassignSource">Чьи товары</label>
          <div class="select-wrap">
            <select
              id="reassignSource"
              ref="sourceSelect"
              v-model.number="sourceId"
              class="select"
              autofocus
            >
              <option v-for="customer in sources" :key="customer.id" :value="customer.id">
                {{ customer.name }}{{ customer.autoPaid ? " — автооплата" : "" }}
              </option>
            </select>
            <ChevronDown
              :size="18"
              :stroke-width="2"
              class="select-wrap__caret"
              aria-hidden="true"
            />
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="reassignTarget">Кому передать</label>
          <div class="select-wrap">
            <select
              id="reassignTarget"
              v-model.number="targetId"
              class="select"
              :class="{ invalid: error }"
              :aria-invalid="error ? 'true' : undefined"
              :aria-describedby="error ? 'reassignError' : undefined"
              @change="error = ''"
            >
              <option v-for="customer in targets" :key="customer.id" :value="customer.id">
                {{ customer.name }}{{ customer.autoPaid ? " — автооплата" : "" }}
              </option>
            </select>
            <ChevronDown
              :size="18"
              :stroke-width="2"
              class="select-wrap__caret"
              aria-hidden="true"
            />
          </div>
          <p v-if="error" id="reassignError" class="field-error" role="alert">{{ error }}</p>
        </div>
        <div v-if="target" class="info-box" :class="{ warn: impact?.resetsPayments }">
          <span>{{ infoText }}</span>
        </div>
        <div class="sheet-actions" style="margin-top: 0">
          <button type="submit" class="sheet-btn primary">Передать</button>
          <button type="button" class="sheet-btn" @click="emit('close')">Отмена</button>
        </div>
      </form>
    </template>

    <template v-else>
      <h1 :id="titleId" class="sheet-title">Сбросить оплаты и передать?</h1>
      <p class="sheet-desc">{{ confirmText }}</p>
      <div class="sheet-actions">
        <button type="button" class="sheet-btn danger" @click="apply">
          Сбросить оплаты и передать
        </button>
        <button ref="backButton" type="button" class="sheet-btn" @click="step = 'pick'">
          Назад
        </button>
      </div>
    </template>
  </AppSheet>
</template>
