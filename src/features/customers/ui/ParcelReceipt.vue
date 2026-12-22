<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
import { byn, t } from "@/core/utils";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import ReceiptCard from "@/features/shared/ui/ReceiptCard.vue";
import { ITEM_FORMS } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import type { CustomerParcelRead } from "../useCustomerDetailQuery";

const props = defineProps<{
  entry: CustomerParcelRead;
}>();

const emit = defineEmits<{
  toggleGoods: [parcelId: number, event: Event];
  toggleShipping: [parcelId: number, event: Event];
  toggleItemPayment: [parcelId: number, itemId: number, event: Event];
}>();

const goodsOpen = ref(false);
</script>

<template>
  <ReceiptCard class="parcel-receipt customer-statement" caption="Оплата заказчика">
    <template #header>
      <div class="parcel-entry parcel-receipt__head" :data-status="props.entry.parcel.status">
        <div class="parcel-entry__date" :title="props.entry.view.date.title">
          <b>{{ props.entry.view.date.day }}</b>
          <span>{{ props.entry.view.date.month }}</span>
        </div>
        <div class="parcel-entry__body min-w-0">
          <div class="parcel-entry__head">
            <b :title="props.entry.view.title">{{ props.entry.view.title }}</b>
          </div>
          <div class="parcel-entry__hint parcel-receipt__hint" :title="props.entry.view.nextStep">
            <span class="parcel-receipt__next">{{ props.entry.view.nextStep }}</span>
            <span class="parcel-debt" :class="props.entry.debtClass">
              {{ props.entry.debtLabel }}
            </span>
          </div>
        </div>
        <RouterLink
          class="btn-icon parcel-receipt__open"
          :data-open-parcel="props.entry.id"
          :aria-label="`Открыть посылку ${props.entry.parcel.name || `Посылка №${props.entry.id}`}`"
          :to="{ name: 'parcel', params: { parcelId: String(props.entry.id) } }"
        >
          <AppIcon name="arrowRight" />
        </RouterLink>
      </div>
    </template>

    <div class="customer-items-fold parcel-receipt__goods">
      <button
        type="button"
        class="parcel-receipt__fold"
        data-parcel-fold
        :aria-expanded="goodsOpen"
        :aria-label="goodsOpen ? 'Свернуть товары' : 'Показать товары'"
        @click="goodsOpen = !goodsOpen"
      >
        <AppIcon name="chevronRight" :class="{ 'is-open': goodsOpen }" />
        <span class="parcel-receipt__fold-count">{{
          t(ITEM_FORMS, props.entry.items.length)
        }}</span>
        <span class="parcel-receipt__fold-meta">
          {{ props.entry.itemsWeightG > 0 ? `${props.entry.itemsWeightG} г` : "вес —" }} ·
          {{ byn(props.entry.payment.share.goods.owed) }}
        </span>
      </button>

      <div v-show="goodsOpen" class="customer-items parcel-receipt__rows">
        <label v-for="row in props.entry.items" :key="row.item.id" class="item-check">
          <input
            type="checkbox"
            :data-toggle-payment="row.item.id"
            :data-parcel="props.entry.id"
            :checked="row.paid"
            :disabled="props.entry.payment.autoPaid"
            @change="emit('toggleItemPayment', props.entry.id, row.item.id, $event)"
          />
          <span class="item-check__title">
            <span class="item-check__name" :title="row.item.name">{{ row.item.name }}</span>
            <span v-if="row.weightG > 0" class="item-check__weight"> {{ row.weightG }} г </span>
          </span>
          <span class="item-check__prices">
            <span class="item-check__price">{{ byn(row.totalPriceBYN + row.deliveryShare) }}</span>
            <span v-if="row.deliveryShare > 0" class="item-check__without-delivery">
              без доставки {{ byn(row.totalPriceBYN) }}
            </span>
          </span>
        </label>
      </div>
    </div>

    <template #footer>
      <div class="settle-entry__checks">
        <label class="pay-summary" :class="{ 'is-paid': props.entry.payment.goodsPaid }">
          <input
            type="checkbox"
            class="pay-summary__input"
            :data-toggle-goods="props.entry.id"
            :checked="props.entry.payment.goodsPaid"
            :indeterminate="props.entry.payment.goodsIndeterminate"
            :disabled="props.entry.payment.autoPaid"
            @change="emit('toggleGoods', props.entry.id, $event)"
          />
          <span class="pay-summary__body">
            <span class="pay-summary__label">Товары</span>
            <span class="pay-summary__note">
              {{ props.entry.payment.goodsPaid ? "оплачено" : "не оплачено" }} · без доставки
            </span>
          </span>
          <span class="pay-summary__amount">{{ byn(props.entry.payment.share.goods.owed) }}</span>
        </label>

        <label
          class="pay-summary pay-summary--delivery"
          :class="{
            'is-paid': props.entry.payment.hasDelivery && props.entry.payment.deliveryPaid,
            'is-locked': !props.entry.payment.hasDelivery,
          }"
        >
          <input
            type="checkbox"
            class="pay-summary__input"
            :data-toggle-shipping="props.entry.id"
            :checked="props.entry.payment.hasDelivery && props.entry.payment.deliveryPaid"
            :disabled="props.entry.payment.autoPaid || !props.entry.payment.hasDelivery"
            @change="emit('toggleShipping', props.entry.id, $event)"
          />
          <span class="pay-summary__body">
            <span class="pay-summary__label">
              {{ props.entry.payment.hasDelivery ? "Доставка" : "Доставка —" }}
            </span>
            <span class="pay-summary__note">
              {{
                !props.entry.payment.hasDelivery
                  ? "цена не задана"
                  : props.entry.payment.autoPaid
                    ? "оплачено · учтено в общем остатке"
                    : `${props.entry.payment.deliveryPaid ? "оплачено" : "не оплачено"} · включена в цены товаров`
              }}
            </span>
          </span>
          <span class="pay-summary__amount">{{
            props.entry.payment.hasDelivery ? byn(props.entry.payment.share.delivery.owed) : "—"
          }}</span>
        </label>
      </div>
    </template>
  </ReceiptCard>
</template>

<style scoped>
.parcel-receipt__head {
  grid-template-columns: 46px minmax(0, 1fr) 44px;
  gap: var(--space-2);
  padding: 0;
  border-top: 0;
}
.parcel-receipt__hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1-5);
}
.parcel-receipt__next {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.parcel-receipt__open {
  align-self: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--color-accent-line);
  border-radius: var(--radius-lg);
  background: var(--color-accent-soft);
  color: var(--color-accent-strong);
}
.parcel-receipt__open:hover {
  background: var(--color-accent-line);
  box-shadow: none;
}
.parcel-receipt__fold {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  inline-size: 100%;
  min-block-size: 44px;
  padding: var(--space-2) var(--space-3);
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-ink-soft);
  cursor: pointer;
  font-size: var(--text-xs);
  font-weight: 600;
  text-align: left;
}
.parcel-receipt__fold :deep(.icon) {
  flex: none;
  inline-size: 14px;
  block-size: 14px;
  transition: transform var(--motion-fast) ease-out;
}
.parcel-receipt__fold :deep(.icon.is-open) {
  transform: rotate(90deg);
}
.parcel-receipt__fold-meta {
  margin-inline-start: auto;
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
  font-weight: 400;
  white-space: nowrap;
}
.parcel-receipt__rows {
  padding-inline: var(--space-3);
}
/* Goods rows on the statement are one ledger line each. The checkbox itself
   keeps the shared .pay-summary__input treatment. */
.item-check {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-2-5);
  min-height: 44px;
  padding: 7px 0;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-ink);
  cursor: pointer;
  font-size: 13px;
}
.parcel-receipt__rows .item-check:last-child {
  border-bottom: 0;
}
.item-check:has(input:checked) {
  color: var(--color-positive);
}
.item-check__title {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}
.item-check__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.item-check__weight {
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}
.item-check__prices {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  line-height: 1.25;
}
.item-check__price {
  font-family: var(--font-mono);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
  white-space: nowrap;
}
.item-check__without-delivery {
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
@media (max-width: 360px) {
  .parcel-receipt__head {
    grid-template-columns: 40px minmax(0, 1fr) 44px;
    gap: var(--space-2);
  }
}
</style>
