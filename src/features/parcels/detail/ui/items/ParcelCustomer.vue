<script setup lang="ts">
import { computed } from "vue";
import { byn, t } from "@/core/utils";
import { itemsWeightG } from "@/features/parcels/kernel/domain";
import type { PaymentRead } from "@/features/payment/paymentFacts";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import CustomerMark from "@/features/customers/kernel/presentation/CustomerMark.vue";
import { ITEM_FORMS } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import {
  parcelDebtClass,
  parcelDebtLabel,
} from "@/features/parcels/kernel/presentation/ParcelDebt";
import type { ItemGroupView } from "../../model/ItemGroups";
import type { Parcel } from "@/features/parcels/kernel/domain";

const props = defineProps<{
  group: ItemGroupView;
  parcel: Parcel;
  payment: PaymentRead;
  foldOpen: boolean;
}>();

const emit = defineEmits<{
  toggleFold: [customerId: number, open: boolean];
  toggleGoods: [customerId: number, checked: boolean];
  toggleShipping: [customerId: number];
}>();

const groupWeightG = computed(() => itemsWeightG(props.group.rows.map((row) => row.item)));

function groupTotal(group: ItemGroupView): number {
  return group.rows.reduce((sum, row) => sum + row.item.totalPriceBYN, 0);
}

const payment = computed(() => props.payment.forCustomer(props.group.customerId));

function debtFacts() {
  return {
    remaining: payment.value.share.remaining,
    autoPaid: payment.value.autoPaid,
    deliveryInvoiced: payment.value.deliveryInvoiced,
  };
}

function onFoldClick(event: MouseEvent): void {
  event.preventDefault();
  emit("toggleFold", props.group.customerId, !props.foldOpen);
}

function onFoldToggle(event: Event): void {
  emit("toggleFold", props.group.customerId, (event.target as HTMLDetailsElement).open);
}
</script>

<template>
  <section
    class="item-group"
    :class="{ 'is-auto-paid': props.group.customer?.autoPaid }"
    data-item-group
    :data-customer="props.group.customerId"
  >
    <div class="parcel-entry item-group__head settle-entry" :data-status="props.parcel.status">
      <CustomerMark :customer="props.group.customer" variant="box" />
      <div class="parcel-entry__body min-w-0">
        <div class="parcel-entry__head">
          <b :title="props.group.name">{{ props.group.label }}</b>
          <span class="parcel-debt" :class="parcelDebtClass(debtFacts())">
            {{ parcelDebtLabel(debtFacts()) }}
          </span>
        </div>
      </div>
      <div class="settle-entry__checks pay-summary-row">
        <label
          v-if="payment.canToggleGoods"
          class="pay-summary payment-bullet"
          :class="{ 'is-paid': payment.goodsPaid }"
        >
          <input
            :indeterminate="payment.goodsIndeterminate"
            type="checkbox"
            class="pay-summary__input item-paid-all"
            :data-customer="props.group.customerId"
            :checked="payment.goodsPaid"
            @change="
              emit(
                'toggleGoods',
                props.group.customerId,
                ($event.target as HTMLInputElement).checked,
              )
            "
          />
          <span class="pay-summary__body">
            <span class="pay-summary__label">Товары:</span>
            <span class="pay-summary__note">
              {{ payment.goodsPaid ? "оплачено" : "не оплачено" }} · без доставки
            </span>
          </span>
          <span class="pay-summary__amount">{{ byn(groupTotal(props.group)) }}</span>
        </label>
        <span
          v-else
          class="pay-summary payment-bullet is-locked"
          :class="{ 'is-paid': payment.goodsPaid }"
        >
          <span class="pay-summary__placeholder" aria-hidden="true"></span>
          <span class="pay-summary__body">
            <span class="pay-summary__label">Товары:</span>
            <span class="pay-summary__note">
              {{ payment.goodsPaid ? "оплачено" : "не оплачено" }} · без доставки
            </span>
          </span>
          <span class="pay-summary__amount">{{ byn(groupTotal(props.group)) }}</span>
        </span>
        <label
          v-if="payment.hasDelivery && payment.canPayShipping"
          class="pay-summary payment-bullet"
          :class="{ 'is-paid': payment.deliveryPaid }"
        >
          <input
            type="checkbox"
            class="pay-summary__input shipping-paid"
            :data-customer="props.group.customerId"
            :checked="payment.deliveryPaid"
            @change="emit('toggleShipping', props.group.customerId)"
          />
          <span class="pay-summary__body">
            <span class="pay-summary__label">Доставка:</span>
            <span class="pay-summary__note">
              {{ payment.deliveryPaid ? "оплачено" : "не оплачено" }}
              · включена в цены товаров
            </span>
          </span>
          <span class="pay-summary__amount">{{ byn(payment.share.delivery.owed) }}</span>
        </label>
        <span
          v-else-if="payment.hasDelivery"
          class="pay-summary payment-bullet is-locked"
          :class="{ 'is-paid': payment.deliveryPaid }"
        >
          <span class="pay-summary__placeholder" aria-hidden="true"></span>
          <span class="pay-summary__body">
            <span class="pay-summary__label">Доставка:</span>
            <span class="pay-summary__note">
              {{ payment.deliveryPaid ? "оплачено" : "не оплачено" }}
              · включена в цены товаров
            </span>
          </span>
          <span class="pay-summary__amount">{{ byn(payment.share.delivery.owed) }}</span>
        </span>
        <span v-else class="pay-summary payment-bullet is-locked">
          <span class="pay-summary__placeholder" aria-hidden="true"></span>
          <span class="pay-summary__body">
            <span class="pay-summary__label">Доставка: —</span>
            <span class="pay-summary__note">цена не задана</span>
          </span>
          <span class="pay-summary__amount">—</span>
        </span>
      </div>
    </div>

    <details class="customer-items-fold" :open="props.foldOpen" @toggle="onFoldToggle">
      <summary class="customer-items-fold__summary" @click="onFoldClick">
        <AppIcon name="chevronRight" />
        <span>{{ t(ITEM_FORMS, props.group.visibleRows.length) }}</span>
        <span class="customer-items-fold__meta">
          {{ groupWeightG > 0 ? `${groupWeightG} г` : "вес —" }} ·
          {{ byn(groupTotal(props.group)) }}
        </span>
      </summary>
      <div class="customer-items"><slot /></div>
    </details>
  </section>
</template>

<style scoped>
/* Customer groups inside the continuous item list. Space, not another rule,
   tells the eye where one person's goods end and the next person's begin. */
.item-group + .item-group {
  margin-top: 18px;
}
.item-group.is-auto-paid > .item-group__head .customer-mark--box {
  border-color: var(--color-accent-line);
  background: var(--color-accent-wash);
  color: var(--color-accent-strong);
}
.settle-entry {
  grid-template-columns: 38px minmax(0, 1fr);
  align-items: start;
  gap: var(--space-2-5);
  padding: var(--space-3) 0;
}
.item-group__head.settle-entry {
  padding-bottom: 0;
  border-bottom: 0;
}
.settle-entry .parcel-entry__head b {
  overflow: visible;
  line-height: 1.3;
  text-overflow: clip;
  white-space: normal;
  overflow-wrap: anywhere;
}
.settle-entry__checks {
  grid-column: 1 / -1;
  margin-top: var(--space-2);
}

@media (max-width: 480px) {
  .item-group + .item-group {
    margin-top: var(--space-3-5);
  }
}

/* The first item root is slotted in from ParcelDetailView, so deep keeps the
   boundary from hiding this one ledger-space rule. */
.item-group .customer-items > :deep(.item:first-child) {
  padding-block-start: 0;
}
.item-group .customer-items-fold {
  border-bottom: 0;
}
/* Locked rows swap the checkbox for this spacer; only this component renders it. */
.pay-summary__placeholder {
  inline-size: 16px;
}
.pay-summary-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.pay-summary-row > .pay-summary:first-child {
  padding-right: var(--space-2);
  border-right: 1px solid var(--color-line);
}
.pay-summary-row > .pay-summary:last-child {
  padding-left: var(--space-2);
}
.settle-entry__checks .pay-summary {
  gap: var(--space-1-5);
  min-block-size: 44px;
  padding: 5px 0;
}
.settle-entry__checks .pay-summary__label,
.settle-entry__checks .pay-summary__amount {
  font-size: var(--text-xs);
}
.settle-entry__checks .pay-summary__note {
  font-size: var(--text-xs);
}
.settle-entry__checks .pay-summary.is-locked {
  color: var(--color-muted);
  cursor: default;
}
.settle-entry__checks .pay-summary.is-paid,
.settle-entry__checks .pay-summary.is-paid .pay-summary__note,
.settle-entry__checks .pay-summary.is-paid .pay-summary__amount {
  color: var(--color-positive);
}

@media (max-width: 360px) {
  .item-group + .item-group {
    margin-top: var(--space-3-5);
  }
}
@container ledger (max-width: 430px) {
  .item-group + .item-group {
    margin-top: var(--space-3-5);
  }
}
@media (max-width: 480px) {
  .pay-summary-row {
    grid-template-columns: minmax(0, 1fr);
  }
  .pay-summary-row > .pay-summary:first-child {
    padding-right: var(--space-0-5);
    border-right: 0;
  }
  .pay-summary-row > .pay-summary:last-child {
    padding-left: var(--space-0-5);
  }
}
</style>
