<script setup lang="ts">
import { computed } from "vue";
import { dateLong } from "./data";
import {
  cleanRatePerKg,
  invoiceRatePerKg,
  itemsWeightTotal,
  parcelById,
} from "./store";

const props = defineProps<{ id: number; editable?: boolean }>();
const emit = defineEmits<{ (e: "edit"): void }>();

const parcel = computed(() => parcelById(props.id));
const invoiceRate = computed(() => invoiceRatePerKg(props.id));
const cleanRate = computed(() => cleanRatePerKg(props.id));
const homeWeight = computed(() => itemsWeightTotal(props.id));

function weightText(grams: number | undefined): string {
  if (!grams) return "—";
  return grams >= 1000 ? `${(grams / 1000).toFixed(2).replace(".", ",")} кг` : `${grams} г`;
}
function rateText(rate: number | null): string {
  return rate == null ? "—" : `${new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rate)} BYN/кг`;
}
</script>

<template>
  <div class="facts-2col">
    <div class="fact-cell">
      <span class="fact-cell__label">Вес по накладной</span>
      <span class="fact-cell__value">{{ weightText(parcel?.weightG) }}</span>
    </div>
    <div class="fact-cell">
      <span class="fact-cell__label">Вес товаров (дома)</span>
      <span class="fact-cell__value">{{ weightText(homeWeight) }}</span>
    </div>
    <div class="fact-cell">
      <span class="fact-cell__label">За кг по накладной</span>
      <span class="fact-cell__value">{{ rateText(invoiceRate) }}</span>
    </div>
    <div class="fact-cell">
      <span class="fact-cell__label">За кг по товарам</span>
      <span class="fact-cell__value">{{ rateText(cleanRate) }}</span>
    </div>
    <div class="fact-cell">
      <span class="fact-cell__label">Отправлена</span>
      <span class="fact-cell__value">
        {{ parcel?.shippedAt ? dateLong(parcel.shippedAt) : "—" }}
      </span>
    </div>
    <div class="fact-cell">
      <span class="fact-cell__label">Получена</span>
      <span class="fact-cell__value">
        {{ parcel?.receivedAt ? dateLong(parcel.receivedAt) : "—" }}
      </span>
    </div>
  </div>
  <button
    v-if="editable"
    type="button"
    class="text-btn calc-edit-btn"
    @click="emit('edit')"
  >
    Доставка и вес
  </button>
</template>
