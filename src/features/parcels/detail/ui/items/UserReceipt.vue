<script setup lang="ts">
import { computed } from "vue";
import { byn, t } from "@/core/utils";
import { itemsWeightG } from "@/features/parcels/kernel/domain";
import type { PaymentRead } from "@/features/payment/paymentFacts";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ReceiptCard from "@/features/shared/ui/ReceiptCard.vue";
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
</script>

<template>
  <ReceiptCard
    class="user-receipt item-group"
    :class="{ 'is-auto-paid': props.group.customer?.autoPaid }"
    :folded="!props.foldOpen"
    caption="Оплата заказчика"
    data-item-group
    :data-customer="props.group.customerId"
  >
    <template #header>
      <div class="item-group__head user-receipt__head" :data-status="props.parcel.status">
        <CustomerMark :customer="props.group.customer" variant="box" />
        <div class="user-receipt__who">
          <div class="user-receipt__title">
            <b :title="props.group.name">{{ props.group.label }}</b>
            <span v-if="props.group.customer?.autoPaid" class="user-receipt__tag">
              автооплата
            </span>
          </div>
          <small>
            {{ t(ITEM_FORMS, props.group.visibleRows.length) }} ·
            {{ groupWeightG > 0 ? `${groupWeightG} г` : "вес —" }}
          </small>
        </div>
        <span class="parcel-debt" :class="parcelDebtClass(debtFacts())">
          {{ parcelDebtLabel(debtFacts()) }}
        </span>
        <button
          type="button"
          class="user-receipt__fold"
          data-customer-fold
          :aria-expanded="props.foldOpen"
          :aria-label="props.foldOpen ? 'Свернуть товары' : 'Показать товары'"
          @click="emit('toggleFold', props.group.customerId, !props.foldOpen)"
        >
          <AppIcon name="chevronRight" :class="{ 'is-open': props.foldOpen }" />
        </button>
      </div>
    </template>

    <div v-show="props.foldOpen" class="user-receipt__rows customer-items" data-customer-goods>
      <slot />
    </div>

    <template #footer>
      <div class="settle-entry__checks">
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
            <span class="pay-summary__label">Товары</span>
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
            <span class="pay-summary__label">Товары</span>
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
            <span class="pay-summary__label">Доставка</span>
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
            <span class="pay-summary__label">Доставка</span>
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
            <span class="pay-summary__label">Доставка —</span>
            <span class="pay-summary__note">цена не задана</span>
          </span>
          <span class="pay-summary__amount">—</span>
        </span>
      </div>
    </template>
  </ReceiptCard>
</template>

<style scoped>
.user-receipt.is-auto-paid .customer-mark--box {
  border-color: var(--color-accent-line);
  background: var(--color-accent-wash);
  color: var(--color-accent-strong);
}
.user-receipt__head {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto 28px;
  align-items: center;
  gap: var(--space-2);
}
.user-receipt__who {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-inline-size: 0;
}
.user-receipt__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-1-5);
  min-inline-size: 0;
}
.user-receipt__title b {
  overflow: hidden;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.user-receipt__tag {
  flex: none;
  padding: 1px var(--space-1-5);
  border: 1px solid var(--color-accent-line);
  border-radius: var(--radius-pill);
  background: var(--color-accent-wash);
  color: var(--color-accent-strong);
  font-size: var(--text-xs);
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
}
.user-receipt__who small {
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
}
.user-receipt__fold {
  display: grid;
  flex: none;
  place-content: center;
  inline-size: 28px;
  block-size: 32px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
}
.user-receipt__fold :deep(.icon) {
  inline-size: 14px;
  block-size: 14px;
  transition: transform var(--motion-fast) ease-out;
}
.user-receipt__fold :deep(.icon.is-open) {
  transform: rotate(90deg);
}
.user-receipt__rows {
  padding-inline: var(--space-3);
}
/* Locked rows swap the checkbox for this spacer so labels stay aligned. */
.pay-summary__placeholder {
  inline-size: 16px;
}
@media (max-width: 360px) {
  .user-receipt__head {
    grid-template-columns: 30px minmax(0, 1fr) 28px;
    gap: var(--space-1) var(--space-2);
  }
  .user-receipt__head > .customer-mark {
    grid-column: 1;
    grid-row: 1 / span 2;
  }
  .user-receipt__who {
    grid-column: 2;
    grid-row: 1;
  }
  .user-receipt__head .parcel-debt {
    grid-column: 2;
    grid-row: 2;
    justify-self: start;
  }
  .user-receipt__fold {
    grid-column: 3;
    grid-row: 1 / span 2;
  }
}
</style>
