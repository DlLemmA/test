<script setup lang="ts">
import { byn } from "@/core/utils";
import type { PaymentRead } from "@/features/payment/paymentFacts";
import AppDropdownMenu from "@/features/shared/ui/AppDropdownMenu.vue";
import AppDropdownMenuItem from "@/features/shared/ui/AppDropdownMenuItem.vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import { isTrackLost, type Parcel } from "@/features/parcels/kernel/domain";
import { unitLabel } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { itemRowFacts } from "../../model/ItemRowFacts";
import { copyTrack } from "../tracks/copyTrack";
import type { ItemRowView } from "../../model/ItemGroups";

const props = defineProps<{
  rows: ItemRowView[];
  customerId: number;
  autoPaid: boolean;
  parcel: Parcel;
  payment: PaymentRead;
}>();

const emit = defineEmits<{
  editItem: [itemId: number, customerId: number];
  moveItem: [itemId: number, customerId: number];
  deleteItem: [itemId: number, customerId: number];
  toggleItemPayment: [itemId: number];
}>();

function facts(row: ItemRowView) {
  return itemRowFacts(props.parcel.status, row.item, props.autoPaid);
}

function badgeClass(row: ItemRowView): string {
  const badge = facts(row).badge;
  return badge ? `state-${badge.class}` : "";
}

function itemPayment(itemId: number) {
  return props.payment.item(itemId);
}

function deliveryShare(itemId: number): number {
  return itemPayment(itemId)?.deliveryShare ?? 0;
}

function itemPaid(itemId: number): boolean {
  return itemPayment(itemId)?.paid ?? false;
}

function showQuantity(row: ItemRowView): boolean {
  return row.item.quantity !== 1 || row.item.unit !== "pcs";
}

function hasMeta(row: ItemRowView): boolean {
  return showQuantity(row) || Boolean(facts(row).compactWeight) || deliveryShare(row.item.id) > 0;
}
</script>

<template>
  <article
    v-for="row in props.rows"
    :key="row.item.id"
    class="item-entry"
    :class="{ 'is-paid': itemPaid(row.item.id), 'is-lost': row.item.status === 'lost' }"
    :data-status="row.item.status"
    :data-search="row.searchText"
    :data-auto-paid="String(props.autoPaid)"
  >
    <label
      class="item-entry__check"
      :class="{ 'is-locked': !facts(row).canPay }"
      :title="itemPaid(row.item.id) ? 'Оплачено' : 'Отметить оплату'"
    >
      <input
        type="checkbox"
        class="pay-summary__input"
        :name="`itemPaid-${row.item.id}`"
        :data-toggle-payment="row.item.id"
        :checked="itemPaid(row.item.id)"
        :disabled="!facts(row).canPay"
        :aria-label="`Оплачено: ${row.item.name}`"
        @change="emit('toggleItemPayment', row.item.id)"
      />
    </label>

    <div class="item-entry__main">
      <div class="item-entry__title">
        <b class="item-entry__name" :title="row.item.name">{{ row.item.name }}</b>
        <span v-if="facts(row).badge" class="parcel-entry__state" :class="badgeClass(row)">
          {{ facts(row).badge?.label }}
        </span>
      </div>

      <div v-if="hasMeta(row)" class="item-entry__meta">
        <span v-if="showQuantity(row)" class="item-entry__qty">
          {{ row.item.quantity }} {{ unitLabel(row.item.unit) }}
        </span>
        <span v-if="facts(row).compactWeight" class="item-entry__weight">
          {{ facts(row).compactWeight }}
        </span>
        <span v-if="deliveryShare(row.item.id) > 0" class="item-entry__without-delivery">
          без доставки {{ byn(row.item.totalPriceBYN) }}
        </span>
      </div>

      <div v-if="facts(row).showTracks" class="item-entry__tracks">
        <template v-for="(track, idx) in row.item.trackNumbers" :key="idx">
          <button
            v-if="track.trim()"
            type="button"
            class="track-value-row"
            :aria-label="`Скопировать трек-номер ${track}`"
            @click="copyTrack(track)"
          >
            <span class="track-index" aria-hidden="true">{{ idx + 1 }}</span>
            <span class="track-code">{{ track }}</span>
            <span v-if="facts(row).showTrackWeights" class="track-weight">
              {{
                isTrackLost(row.item, idx)
                  ? "потерян"
                  : (row.item.weightsG[idx] || 0) > 0
                    ? `${row.item.weightsG[idx]} г`
                    : "вес не задан"
              }}
            </span>
          </button>
          <span v-else class="track-value-row">
            <span class="track-index" aria-hidden="true">{{ idx + 1 }}</span>
            <span class="track-code">—</span>
          </span>
        </template>
      </div>
    </div>

    <div class="item-entry__side">
      <span class="item-entry__price" :class="{ 'is-paid': itemPaid(row.item.id) }">
        {{ byn(row.item.totalPriceBYN + deliveryShare(row.item.id)) }}
      </span>
      <div
        v-if="facts(row).canEdit || facts(row).canMove || facts(row).canDelete"
        class="item-entry__actions"
      >
        <button
          v-if="facts(row).canEdit"
          type="button"
          class="btn-icon"
          :data-edit="row.item.id"
          @click="emit('editItem', row.item.id, props.customerId)"
        >
          <span class="sr-only">Изменить товар «{{ row.item.name }}»</span>
          <AppIcon name="pencil" />
        </button>
        <AppDropdownMenu
          v-if="facts(row).canMove || facts(row).canDelete"
          :label="`Действия с товаром «${row.item.name}»`"
          :title="`Действия с товаром «${row.item.name}»`"
        >
          <AppDropdownMenuItem
            v-if="facts(row).canMove"
            :data-move="row.item.id"
            :aria-label="`Переместить товар «${row.item.name}»`"
            @select="emit('moveItem', row.item.id, props.customerId)"
          >
            <AppIcon name="arrowRight" /> Переместить
          </AppDropdownMenuItem>
          <AppDropdownMenuItem
            v-if="facts(row).canDelete"
            class="is-danger"
            :data-delete="row.item.id"
            :aria-label="`Удалить товар «${row.item.name}»`"
            @select="emit('deleteItem', row.item.id, props.customerId)"
          >
            <AppIcon name="trash" /> Удалить
          </AppDropdownMenuItem>
        </AppDropdownMenu>
      </div>
    </div>
  </article>
</template>

<style scoped>
/* Payment stays on the left edge, goods facts in the middle and money/actions
   on the right, so the two kinds of controls never compete for the same tap. */
.item-entry {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  align-items: start;
  gap: var(--space-2);
  padding: var(--space-2-5) 0;
  border-bottom: 1px solid var(--color-line);
}
.item-entry:last-child {
  border-bottom: 0;
}
.item-entry__check {
  display: flex;
  align-items: center;
  justify-content: center;
  inline-size: 20px;
  min-block-size: 28px;
  margin-block-start: -4px;
  cursor: pointer;
}
.item-entry__check.is-locked {
  cursor: not-allowed;
}
.item-entry__main {
  min-inline-size: 0;
}
.item-entry__title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1-5);
}
.item-entry__name {
  color: var(--color-ink);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.item-entry.is-paid .item-entry__name {
  color: var(--color-positive);
}
.item-entry.is-lost .item-entry__name {
  color: var(--color-muted);
  text-decoration: line-through;
  text-decoration-color: var(--color-line-strong);
}
.item-entry .parcel-entry__state {
  position: static;
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--color-negative-wash);
  color: var(--color-danger);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.item-entry .parcel-entry__state::before {
  display: none;
}
.item-entry__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-1-5);
  margin-top: 2px;
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.item-entry__weight,
.item-entry__without-delivery {
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.item-entry__tracks {
  display: flex;
  flex-wrap: wrap;
  gap: 2px var(--space-2);
  margin-top: 3px;
}
.track-value-row {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  min-block-size: 24px;
  padding: 1px 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
}
button.track-value-row {
  cursor: pointer;
}
button.track-value-row:hover .track-code,
button.track-value-row:active .track-code {
  color: var(--color-accent-strong);
}
.track-index {
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}
.track-code {
  color: var(--color-ink);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.track-weight {
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.item-entry__side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-1);
}
.item-entry__price {
  color: var(--color-ink);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
  line-height: 1.4;
  white-space: nowrap;
}
.item-entry__price.is-paid {
  color: var(--color-positive);
}
/* Edit and move/delete are utility actions, kept apart from the payment
   checkbox and the money on the opposite edge. */
.item-entry__actions {
  display: flex;
  gap: 2px;
}
.item-entry__actions > .btn-icon {
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-muted);
}
.item-entry__actions > .btn-icon :deep(svg) {
  width: 13px;
  height: 13px;
}
.item-entry__actions > .btn-icon:hover {
  background: var(--color-accent-wash);
  color: var(--color-accent-strong);
}
.item-entry__actions :deep(.entry-menu__trigger) {
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-muted);
  font-size: 15px;
  letter-spacing: 0.05em;
}
@media (pointer: coarse) {
  .item-entry__actions > .btn-icon,
  .item-entry__actions :deep(.entry-menu__trigger) {
    min-inline-size: 44px;
    min-block-size: 44px;
  }
}
</style>
