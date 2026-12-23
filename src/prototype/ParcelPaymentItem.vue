<script setup lang="ts">
import { computed } from "vue";
import { cny, formatWeight, money, type Item } from "./data";
import {
  customerById,
  itemDeliveryShare,
  itemIsPaid,
  itemTotalBYN,
  itemWeight,
  round2,
} from "./store";

const props = defineProps<{
  item: Item;
  parcelId: number;
  disabled?: boolean;
  showCustomer?: boolean;
}>();

const emit = defineEmits<{ (e: "toggle", itemId: number): void }>();

const paid = computed(() => itemIsPaid(props.item));
const customerName = computed(() => customerById(props.item.customerId)?.name ?? "");
const goods = computed(() => itemTotalBYN(props.item));
const share = computed(() => itemDeliveryShare(props.parcelId, props.item.id));
const total = computed(() => round2(goods.value + (share.value ?? 0)));
const weight = computed(() => {
  const grams = itemWeight(props.item);
  return grams > 0 ? formatWeight(grams) : "вес —";
});
const tracks = computed(() =>
  props.item.trackNumbers.filter((track) => track.trim().length > 0),
);
</script>

<template>
  <div class="pay-item" :class="{ 'is-paid': paid }">
    <label class="item-check" :class="{ locked: disabled }">
      <input
        type="checkbox"
        class="check-box"
        :checked="paid"
        :disabled="disabled"
        :aria-label="`${paid ? 'Оплачено' : 'Отметить оплату'}: ${item.name}`"
        @change="emit('toggle', item.id)"
      />
    </label>
    <div class="pay-item__body">
      <div class="pay-item__top">
        <span class="pay-item__name">{{ item.name }}</span>
        <span class="pay-item__amount">{{ money(total) }}</span>
      </div>
      <div class="pay-item__meta">
        {{ item.quantity }} шт × {{ cny(item.priceCNY) }}
        <template v-if="showCustomer"> · {{ customerName }}</template>
        · {{ weight }}
        <template v-if="tracks.length">
          · <span class="mono">{{ tracks.join(" · ") }}</span>
        </template>
      </div>
      <div v-if="share != null && share > 0" class="pay-item__meta pay-item__meta--sub">
        {{ money(goods) }} + {{ money(share) }} доставка
      </div>
    </div>
  </div>
</template>
