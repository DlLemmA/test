<script setup lang="ts">
import { ref, watch } from "vue";
import AppSheet from "./AppSheet.vue";
import { parcelById, saveShipping } from "./store";

const props = defineProps<{ open: boolean; id: number }>();

const emit = defineEmits<{ (e: "close"): void }>();

const cost = ref("");
const weight = ref("");
const errors = ref<{ cost: string; weight: string }>({ cost: "", weight: "" });

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    const parcel = parcelById(props.id);
    cost.value = parcel?.shippingCostBYN != null ? String(parcel.shippingCostBYN) : "";
    weight.value = parcel?.weightG != null ? String(parcel.weightG) : "";
    errors.value = { cost: "", weight: "" };
  },
  { immediate: true },
);

function onWeightInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  weight.value = target.value.replace(/\D/g, "").slice(0, 6);
  target.value = weight.value;
  errors.value.weight = "";
}

function submit(): void {
  const costValue = Number(cost.value.replace(",", "."));
  const weightValue = Number(weight.value);
  const next = { cost: "", weight: "" };
  if (!Number.isFinite(costValue) || costValue <= 0) {
    next.cost = "Укажите стоимость посылки больше нуля";
  }
  if (!Number.isInteger(weightValue) || weightValue <= 0) {
    next.weight = "Укажите вес по накладной в граммах";
  }
  errors.value = next;
  if (next.cost) {
    document.getElementById(`se-cost-${props.id}`)?.focus();
    return;
  }
  if (next.weight) {
    document.getElementById(`se-weight-${props.id}`)?.focus();
    return;
  }
  saveShipping(props.id, costValue, weightValue);
  emit("close");
}
</script>

<template>
  <AppSheet :open="open" labelledby="shipping-edit-title" @close="emit('close')">
    <h1 id="shipping-edit-title" class="sheet-title">Доставка и вес</h1>
    <p class="sheet-desc">
      Стоимость посылки и вес по накладной. Можно отменить сразу после сохранения.
    </p>
    <form class="stack gap-4 mt-4" novalidate @submit.prevent="submit">
      <div class="field">
        <label class="field-label" :for="`se-cost-${id}`">Стоимость посылки, BYN</label>
        <input
          :id="`se-cost-${id}`"
          v-model="cost"
          class="input"
          :class="{ invalid: errors.cost }"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          autofocus
          :aria-invalid="errors.cost ? 'true' : undefined"
          @input="errors.cost = ''"
        />
        <p v-if="errors.cost" class="field-error" role="alert">{{ errors.cost }}</p>
      </div>
      <div class="field">
        <label class="field-label" :for="`se-weight-${id}`">Вес по накладной, г</label>
        <input
          :id="`se-weight-${id}`"
          :value="weight"
          class="input"
          :class="{ invalid: errors.weight }"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          :aria-invalid="errors.weight ? 'true' : undefined"
          @input="onWeightInput"
        />
        <p v-if="errors.weight" class="field-error" role="alert">{{ errors.weight }}</p>
      </div>
      <div class="sheet-actions" style="margin-top: 0">
        <button type="submit" class="sheet-btn primary">Сохранить</button>
        <button type="button" class="sheet-btn" @click="emit('close')">Отмена</button>
      </div>
    </form>
  </AppSheet>
</template>
