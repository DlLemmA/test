<script setup lang="ts">
import { reactive, ref } from "vue";
import { parcelById, completeShipment } from "./store";

const props = defineProps<{ id: number }>();

const parcel = () => parcelById(props.id);

const cost = ref(parcel()?.shippingCostBYN != null ? String(parcel()?.shippingCostBYN) : "");
const weight = ref(parcel()?.weightG != null ? String(parcel()?.weightG) : "");
const errors = reactive<{ cost: string; weight: string }>({ cost: "", weight: "" });

function clear(field: "cost" | "weight"): void {
  if (errors[field]) errors[field] = "";
}

function onWeightInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  weight.value = target.value.replace(/\D/g, "").slice(0, 6);
  target.value = weight.value;
  clear("weight");
}

function submit(): void {
  const costValue = Number(cost.value.replace(",", "."));
  const weightValue = Number(weight.value);
  if (!Number.isFinite(costValue) || costValue <= 0) {
    errors.cost = "Укажите стоимость посылки больше нуля";
  }
  if (!Number.isInteger(weightValue) || weightValue <= 0) {
    errors.weight = "Укажите вес по накладной в граммах";
  }
  if (errors.cost) {
    document.getElementById(`wf-cost-${props.id}`)?.focus();
    return;
  }
  if (errors.weight) {
    document.getElementById(`wf-weight-${props.id}`)?.focus();
    return;
  }
  completeShipment(props.id, costValue, weightValue);
}
</script>

<template>
  <form class="waybill-form stack gap-4" novalidate @submit.prevent="submit">
    <div class="field">
      <label class="field-label" :for="`wf-cost-${id}`">Стоимость посылки, BYN</label>
      <input
        :id="`wf-cost-${id}`"
        v-model="cost"
        class="input"
        :class="{ invalid: errors.cost }"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        placeholder="24,60"
        :aria-invalid="errors.cost ? 'true' : undefined"
        :aria-describedby="errors.cost ? `wf-cost-error-${id}` : undefined"
        @input="clear('cost')"
      />
      <p
        v-if="errors.cost"
        :id="`wf-cost-error-${id}`"
        class="field-error"
        role="alert"
      >
        {{ errors.cost }}
      </p>
    </div>
    <div class="field">
      <label class="field-label" :for="`wf-weight-${id}`">Вес по накладной, г</label>
      <input
        :id="`wf-weight-${id}`"
        :value="weight"
        class="input"
        :class="{ invalid: errors.weight }"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        placeholder="1240"
        :aria-invalid="errors.weight ? 'true' : undefined"
        :aria-describedby="errors.weight ? `wf-weight-error-${id}` : undefined"
        @input="onWeightInput"
      />
      <p
        v-if="errors.weight"
        :id="`wf-weight-error-${id}`"
        class="field-error"
        role="alert"
      >
        {{ errors.weight }}
      </p>
    </div>
    <p class="field-hint">
      Данные из накладной. После сохранения посылка станет «Отправлена».
    </p>
    <button type="submit" class="btn btn-primary btn-full">Сохранить и отправить</button>
  </form>
</template>

<style scoped>
.waybill-form {
  width: 100%;
}
</style>
