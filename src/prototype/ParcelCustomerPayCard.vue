<script setup lang="ts">
import { computed } from "vue";
import { Info } from "@lucide/vue";
import { itemsWord, money, type Customer } from "./data";
import ParcelPaymentItem from "./ParcelPaymentItem.vue";
import {
  customerParcelDebt,
  goodsSummary,
  parcelCustomerAmount,
  parcelCustomerItems,
  paymentOf,
  shippingShare,
} from "./store";

const props = defineProps<{ parcelId: number; customer: Customer }>();
const emit = defineEmits<{
  (e: "toggle-item", itemId: number): void;
  (e: "toggle-goods", customerId: number): void;
  (e: "toggle-shipping", customerId: number): void;
}>();

const items = computed(() => parcelCustomerItems(props.parcelId, props.customer.id));
const units = computed(() => items.value.reduce((sum, item) => sum + item.quantity, 0));
const amount = computed(() => parcelCustomerAmount(props.parcelId, props.customer.id));
const debt = computed(() => customerParcelDebt(props.parcelId, props.customer.id));
const goods = computed(() => goodsSummary(props.parcelId, props.customer.id));
const payment = computed(() => paymentOf(props.parcelId, props.customer.id));
const share = computed(() => shippingShare(props.parcelId, props.customer.id));
const initial = computed(() => props.customer.name.trim().slice(0, 1).toUpperCase());

const goodsNote = computed(() => {
  if (goods.value.allPaid) return "оплачено";
  if (goods.value.partial) return `оплачено ${goods.value.paidCount} из ${goods.value.itemCount}`;
  return "не оплачено";
});
const shippingNote = computed(() => {
  if (share.value == null) return "цена появится после накладной";
  return payment.value.shippingPaid ? "оплачено" : "ожидает оплаты";
});
</script>

<template>
  <div class="pay-card">
    <div class="customer-row">
      <span class="avatar" aria-hidden="true">{{ initial }}</span>
      <div class="customer-row__body">
        <div class="customer-row__name">{{ customer.name }}</div>
        <div class="customer-row__meta">
          {{ itemsWord(units) }} · {{ money(amount) }}
        </div>
      </div>
      <span v-if="customer.autoPaid" class="meta-tag muted">Автооплата</span>
      <span v-else-if="debt > 0" class="meta-tag accent">Долг {{ money(debt) }}</span>
      <span v-else class="meta-tag ok">Оплачено</span>
    </div>

    <label
      v-if="!customer.autoPaid"
      class="pay-check-row"
      :class="{ 'is-paid': goods.allPaid }"
    >
      <input
        type="checkbox"
        class="check-box"
        :indeterminate="goods.partial"
        :checked="goods.allPaid"
        :aria-label="`Товары оплачены: ${customer.name}`"
        @change="emit('toggle-goods', customer.id)"
      />
      <span class="pay-check-row__text">
        <span><b>Товары</b> · {{ goodsNote }}</span>
      </span>
      <span class="pay-check-row__amount">{{ money(amount) }}</span>
    </label>

    <ParcelPaymentItem
      v-for="item in items"
      :key="item.id"
      :item="item"
      :parcel-id="parcelId"
      :disabled="customer.autoPaid"
      @toggle="emit('toggle-item', $event)"
    />

    <div v-if="customer.autoPaid" class="auto-note">
      <Info :size="16" :stroke-width="2" aria-hidden="true" />
      <span>Автооплата: товары и доставка оплачиваются автоматически.</span>
    </div>
    <label
      v-else
      class="pay-check-row"
      :class="{
        'is-paid': payment.shippingPaid && share != null,
        locked: share == null,
      }"
    >
      <input
        type="checkbox"
        class="check-box"
        :checked="payment.shippingPaid && share != null"
        :disabled="share == null"
        :aria-label="`Доставка оплачена: ${customer.name}`"
        @change="emit('toggle-shipping', customer.id)"
      />
      <span class="pay-check-row__text">
        <span><b>Доставка</b> · {{ shippingNote }}</span>
      </span>
      <span class="pay-check-row__amount">
        {{ share == null ? "—" : money(share) }}
      </span>
    </label>
  </div>
</template>
