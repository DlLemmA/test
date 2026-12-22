<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from "vue";
import CustomerFilterChip from "@/features/customers/ui/CustomerFilterChip.vue";
import type { Customer } from "@/features/customers/kernel/domain";
import type { PaymentRead } from "@/features/payment/paymentFacts";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import type { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import { buildItemGroups, itemSearchCountText, type MissingFilter } from "../../model/ItemGroups";
import { itemStageFacts, type ItemFormStep } from "../../model/ItemRowFacts";
import ParcelCustomerItems from "./ParcelCustomerItems.vue";
import UserReceipt from "./UserReceipt.vue";

const props = defineProps<{
  items: ParcelItem[];
  customers: Customer[];
  parcel: Parcel;
  payment: PaymentRead;
  unconfirmedItemIds: ReadonlySet<number>;
  missingWeightItemIds: ReadonlySet<number>;
}>();

const emit = defineEmits<{
  addItem: [];
  editItem: [itemId: number, step: ItemFormStep];
  moveItem: [itemId: number];
  deleteItem: [itemId: number];
  toggleGoods: [customerId: number, checked: boolean];
  toggleShipping: [customerId: number];
  toggleItemPayment: [itemId: number];
}>();

const searchQuery = shallowRef("");
const customerFilter = shallowRef<number | null>(null);
const unweightedOnly = shallowRef(false);
const closedFolds = shallowRef<ReadonlySet<number>>(new Set());
const countText = shallowRef("");
let countTimer: ReturnType<typeof setTimeout> | null = null;

const unweightedItems = computed(() =>
  props.parcel.status === "received" ? props.missingWeightItemIds.size : 0,
);
const activeFilter = computed<MissingFilter>(() => (unweightedOnly.value ? "weights" : null));
const stage = computed(() => itemStageFacts(props.parcel.status));
const customerOptions = computed(() => {
  const present = new Set(props.items.map((item) => item.customerId));
  return props.customers.filter((customer) => present.has(customer.id));
});

const itemGroups = computed(() =>
  buildItemGroups(
    props.items,
    props.customers,
    props.parcel.status,
    {
      unconfirmedItemIds: props.unconfirmedItemIds,
      missingWeightItemIds: props.missingWeightItemIds,
    },
    searchQuery.value,
    activeFilter.value,
    customerFilter.value,
  ),
);
const searching = computed(
  () =>
    itemGroups.value.result.queryLength > 0 ||
    activeFilter.value !== null ||
    customerFilter.value !== null,
);
const noResults = computed(() => searching.value && itemGroups.value.result.visible === 0);
const showUnweightedFilter = computed(
  () => stage.value.canFilterMissingWeights && (unweightedItems.value > 0 || unweightedOnly.value),
);

watch(
  () => props.parcel.id,
  () => {
    searchQuery.value = "";
    customerFilter.value = null;
    unweightedOnly.value = false;
    closedFolds.value = new Set();
  },
);

function toggleFold(customerId: number, open: boolean): void {
  const closed = !open;
  if (closed === closedFolds.value.has(customerId)) return;
  const next = new Set(closedFolds.value);
  if (closed) next.add(customerId);
  else next.delete(customerId);
  closedFolds.value = next;
}

watch([searching, itemGroups], ([active, groups]) => {
  if (!active) return;
  const next = new Set(closedFolds.value);
  let changed = false;
  for (const group of groups.groups) {
    if (group.visibleRows.length > 0 && next.delete(group.customerId)) changed = true;
  }
  if (changed) closedFolds.value = next;
});

watch(
  () => itemGroups.value.result,
  (result) => {
    if (countTimer) clearTimeout(countTimer);
    countTimer = setTimeout(() => {
      countText.value = itemSearchCountText(result);
    }, 180);
  },
  { immediate: true },
);

onScopeDispose(() => {
  if (countTimer) clearTimeout(countTimer);
});

function clearSearch(): void {
  searchQuery.value = "";
  customerFilter.value = null;
  unweightedOnly.value = false;
}

function openEdit(itemId: number, step = stage.value.defaultItemStep): void {
  emit("editItem", itemId, step);
}

function openMove(itemId: number): void {
  emit("moveItem", itemId);
}

function openDelete(itemId: number): void {
  emit("deleteItem", itemId);
}
</script>

<template>
  <div
    v-if="props.items.length > 0"
    class="item-search"
    role="search"
    aria-label="Поиск товаров в посылке"
  >
    <label class="sr-only" for="parcelItemSearch"> Поиск по товарам, заказчикам и трекам </label>
    <input
      id="parcelItemSearch"
      v-model="searchQuery"
      class="search-field item-search__input"
      type="search"
      name="itemSearch"
      enterkeyhint="search"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="none"
      spellcheck="false"
      placeholder="Товар, заказчик или трек"
      @keydown.esc.prevent="clearSearch"
    />
    <div class="item-search__filters">
      <CustomerFilterChip
        v-if="customerOptions.length > 0"
        v-model="customerFilter"
        :customers="customerOptions"
      />
      <button
        v-if="showUnweightedFilter"
        type="button"
        id="missingWeightFilter"
        class="filter-chip"
        :aria-pressed="unweightedOnly"
        :title="unweightedOnly ? 'Снять фильтр «Без веса»' : 'Показать товары без веса'"
        @click="unweightedOnly = !unweightedOnly"
      >
        <span>Без веса</span>
        <b>{{ unweightedItems }}</b>
      </button>
    </div>
    <span
      id="parcelItemSearchCount"
      class="item-search__count"
      role="status"
      aria-live="polite"
      :hidden="countText.length === 0"
      >{{ countText }}</span
    >
  </div>

  <section class="section">
    <header class="section-title with-action">
      <h2>Товары</h2>
      <button
        v-if="stage.canAddItem"
        type="button"
        class="text-btn"
        id="addItem"
        @click="emit('addItem')"
      >
        <AppIcon name="plus" /> Добавить
      </button>
    </header>
    <div id="parcelItemsList">
      <div v-if="props.items.length === 0" class="empty">
        Товаров пока нет. Добавьте позицию — треки можно заполнить позже.
      </div>
      <UserReceipt
        v-for="group in itemGroups.groups"
        :key="group.customerId"
        :group="group"
        :parcel="props.parcel"
        :payment="props.payment"
        :fold-open="!closedFolds.has(group.customerId)"
        @toggle-fold="toggleFold"
        @toggle-goods="(customerId, checked) => emit('toggleGoods', customerId, checked)"
        @toggle-shipping="emit('toggleShipping', $event)"
      >
        <ParcelCustomerItems
          :rows="group.visibleRows"
          :customer-id="group.customerId"
          :auto-paid="group.customer?.autoPaid ?? false"
          :parcel="props.parcel"
          :payment="props.payment"
          @edit-item="(itemId) => openEdit(itemId)"
          @move-item="openMove"
          @delete-item="openDelete"
          @toggle-item-payment="emit('toggleItemPayment', $event)"
        />
      </UserReceipt>
      <p
        v-if="props.items.length > 0"
        id="parcelItemNoResults"
        class="empty item-search__empty"
        :hidden="!noResults"
      >
        Ничего не найдено. Попробуйте другое название или сбросьте фильтр.
      </p>
    </div>
  </section>
</template>

<style scoped>
/* Only the goods section uses this heading; the .section chrome is shared. */
.section-title {
  margin: 0;
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--color-line);
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--color-ink);
}
.section-title.with-action {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.section-title h2 {
  margin: 0;
  font-size: inherit;
  font-weight: inherit;
  text-wrap: balance;
}
/* Goods search follows the tracks page: one field and a filter row. */
.item-search {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-block: var(--space-2) var(--space-2-5);
  border-bottom: 1px solid var(--color-line);
}
.item-search__filters {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-inline-size: 0;
}
.item-search__count {
  padding-inline-start: var(--space-0-5);
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.item-search__empty {
  padding-block: var(--space-3-5) var(--space-1);
}
/* Customer cards are separated by a larger gap than the goods rows inside. */
#parcelItemsList {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  margin-top: var(--space-4);
}
</style>
