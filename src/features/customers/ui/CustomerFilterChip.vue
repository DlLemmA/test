<script setup lang="ts">
// Filter chip for choosing one customer from a list. Unlike CustomerCombo it
// never creates customers: an empty selection means "all customers".
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import type { Customer } from "@/features/customers/kernel/domain";
import CustomerMark from "@/features/customers/kernel/presentation/CustomerMark.vue";
import {
  customerKey,
  customerLabel,
} from "@/features/customers/kernel/presentation/CustomerPresentation";
import AppDrawer from "@/features/shared/ui/AppDrawer.vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";

const customer = defineModel<number | null>({ required: true });

const props = defineProps<{
  customers: readonly Customer[];
}>();

const drawerOpen = ref(false);
const search = ref("");
const chipButton = useTemplateRef<HTMLButtonElement>("chipButton");
const selected = computed(
  () => props.customers.find((entry) => entry.id === customer.value) ?? null,
);
const showSearch = computed(() => props.customers.length > 5);
const filteredCustomers = computed(() => {
  const needle = customerKey(search.value);
  if (!needle) return props.customers;
  return props.customers.filter((entry) => customerKey(entry.name).includes(needle));
});

watch(drawerOpen, (open) => {
  if (open) search.value = "";
});

function choose(customerId: number | null): void {
  customer.value = customerId;
  drawerOpen.value = false;
}

async function clearCustomer(): Promise<void> {
  customer.value = null;
  await nextTick();
  chipButton.value?.focus();
}
</script>

<template>
  <div class="filter-chip customer-filter-chip" :class="{ 'is-active': selected !== null }">
    <button
      ref="chipButton"
      type="button"
      class="customer-filter-chip__main"
      data-customer-chip
      :aria-label="
        selected
          ? `Заказчик: ${customerLabel(selected)}. Изменить заказчика`
          : 'Заказчик: все. Выбрать заказчика'
      "
      @click="drawerOpen = true"
    >
      <AppIcon name="user" />
      <span class="customer-filter-chip__label">
        <span class="customer-filter-chip__prefix">Заказчик:</span>
        <span class="customer-filter-chip__value">{{
          selected ? customerLabel(selected) : "все"
        }}</span>
      </span>
      <span v-if="!selected" class="customer-filter-chip__caret" aria-hidden="true" />
    </button>
    <button
      v-if="selected"
      type="button"
      class="customer-filter-chip__clear"
      aria-label="Сбросить заказчика"
      data-customer-filter-clear
      @click="clearCustomer"
    >
      <AppIcon name="x" />
    </button>
  </div>

  <AppDrawer :open="drawerOpen" title="Заказчик" @update:open="drawerOpen = $event">
    <div class="customer-filter-drawer">
      <label v-if="showSearch" class="sr-only" for="customerFilterSearch">
        Поиск по заказчикам
      </label>
      <input
        v-if="showSearch"
        id="customerFilterSearch"
        v-model="search"
        class="search-field customer-filter-drawer__search"
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        placeholder="Найти заказчика"
      />

      <div class="customer-filter-list">
        <button
          type="button"
          class="customer-filter-option"
          :class="{ 'is-selected': customer === null }"
          :aria-pressed="customer === null"
          data-customer-option="all"
          @click="choose(null)"
        >
          <span class="customer-filter-option__identity">
            <span class="customer-filter-option__all"><AppIcon name="users" /></span>
            <span>Все заказчики</span>
          </span>
          <AppIcon v-if="customer === null" name="check" />
        </button>

        <button
          v-for="entry in filteredCustomers"
          :key="entry.id"
          type="button"
          class="customer-filter-option"
          :class="{ 'is-selected': customer === entry.id }"
          :aria-pressed="customer === entry.id"
          :data-customer-option="entry.id"
          @click="choose(entry.id)"
        >
          <span class="customer-filter-option__identity">
            <CustomerMark :customer="entry" variant="list" />
            <span>{{ customerLabel(entry) }}</span>
          </span>
          <AppIcon v-if="customer === entry.id" name="check" />
        </button>
      </div>

      <p v-if="filteredCustomers.length === 0" class="customer-filter-drawer__empty">
        Заказчик не найден. Измените запрос.
      </p>
    </div>
  </AppDrawer>
</template>

<style scoped>
.customer-filter-chip {
  flex: 1 1 auto;
  align-items: stretch;
  gap: 0;
  min-inline-size: 0;
  block-size: 44px;
  padding: 0;
}
.customer-filter-chip__main {
  display: inline-flex;
  flex: 1 1 auto;
  align-items: center;
  gap: var(--space-1-5);
  block-size: 44px;
  min-inline-size: 0;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-sheet);
  background: transparent;
  color: inherit;
  font-size: var(--text-sm);
  font-weight: 600;
  white-space: nowrap;
}
.customer-filter-chip__main :deep(.icon) {
  flex: none;
  inline-size: 16px;
  block-size: 16px;
}
.customer-filter-chip__label {
  display: inline-flex;
  flex: 1 1 auto;
  align-items: baseline;
  gap: var(--space-1);
  min-inline-size: 0;
}
.customer-filter-chip__prefix {
  flex: none;
  font-weight: 500;
  opacity: 0.78;
}
.customer-filter-chip__value {
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.customer-filter-chip__caret {
  flex: none;
  inline-size: 6px;
  block-size: 6px;
  margin-inline-start: 2px;
  border-inline-end: 2px solid currentColor;
  border-block-end: 2px solid currentColor;
  opacity: 0.7;
  transform: translateY(-2px) rotate(45deg);
}
.customer-filter-chip__clear {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  inline-size: 44px;
  block-size: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sheet);
  background: transparent;
  color: inherit;
}
.customer-filter-drawer {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.customer-filter-drawer__search {
  min-block-size: 44px;
}
.customer-filter-list {
  display: flex;
  flex-direction: column;
}
.customer-filter-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-block-size: 52px;
  padding: var(--space-2) var(--space-1);
  border: 0;
  border-bottom: 1px solid var(--color-line);
  border-radius: 0;
  background: transparent;
  color: var(--color-ink);
  font-size: var(--text-base);
  font-weight: 500;
  text-align: left;
}
.customer-filter-option:last-child {
  border-bottom: 0;
}
.customer-filter-option.is-selected {
  color: var(--color-accent-strong);
  font-weight: 650;
}
.customer-filter-option__identity {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2-5);
  min-inline-size: 0;
}
.customer-filter-option__identity > span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.customer-filter-option__all {
  display: grid;
  place-items: center;
  inline-size: 28px;
  block-size: 28px;
  flex: none;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  color: var(--color-muted);
}
.customer-filter-option__all :deep(.icon) {
  inline-size: 15px;
  block-size: 15px;
}
.customer-filter-drawer__empty {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--text-sm);
}
</style>
