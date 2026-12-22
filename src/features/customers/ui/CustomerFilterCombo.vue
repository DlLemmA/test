<script setup lang="ts">
// Filter combobox for picking one customer from a list. Unlike CustomerCombo it
// never creates customers: an empty selection means "all customers".
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxRoot,
  ComboboxViewport,
} from "reka-ui";
import { computed, ref } from "vue";
import type { Customer } from "@/features/customers/kernel/domain";
import {
  customerLabel,
  rankCustomers,
} from "@/features/customers/kernel/presentation/CustomerPresentation";

const ALL_KEY = "all";

const props = defineProps<{
  customers: readonly Customer[];
  modelValue: number | null;
  inputId?: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [customerId: number | null];
}>();

const search = ref("");
const options = computed(() => rankCustomers([...props.customers], ""));
const selectedKey = computed(() =>
  props.modelValue === null ? ALL_KEY : String(props.modelValue),
);

function displayValue(value: unknown): string {
  if (value === ALL_KEY || value === undefined || value === null) return "";
  const customer = props.customers.find((entry) => String(entry.id) === String(value));
  return customer ? customerLabel(customer) : "";
}

function onUpdate(value: unknown): void {
  emit(
    "update:modelValue",
    value === null || value === undefined || value === ALL_KEY ? null : Number(value),
  );
}
</script>

<template>
  <div class="customer-filter-combo">
    <label class="sr-only" :for="inputId ?? 'customerFilterInput'">Заказчик</label>
    <ComboboxRoot
      :model-value="selectedKey"
      open-on-focus
      open-on-click
      @update:model-value="onUpdate"
    >
      <ComboboxAnchor class="picker">
        <ComboboxInput
          :id="inputId ?? 'customerFilterInput'"
          v-model="search"
          :display-value="displayValue"
          class="picker__control"
          data-customer-filter
          aria-autocomplete="list"
          autocomplete="off"
          placeholder="Все заказчики"
        />
        <span class="picker__caret" aria-hidden="true" />
      </ComboboxAnchor>
      <ComboboxContent class="customer-filter-combo__list" position="inline">
        <ComboboxViewport class="customer-filter-combo__viewport">
          <ComboboxEmpty class="customer-filter-combo__empty">Нет заказчиков</ComboboxEmpty>
          <ComboboxItem
            :value="ALL_KEY"
            text-value="Все заказчики"
            class="customer-filter-combo__option"
            data-customer-option="all"
          >
            Все заказчики
          </ComboboxItem>
          <ComboboxItem
            v-for="customer in options"
            :key="customer.id"
            :value="String(customer.id)"
            :text-value="customerLabel(customer)"
            class="customer-filter-combo__option"
            :data-customer-option="customer.id"
          >
            {{ customerLabel(customer) }}
          </ComboboxItem>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxRoot>
  </div>
</template>

<style scoped>
.customer-filter-combo {
  position: relative;
  flex: 0 1 11rem;
  min-inline-size: 9rem;
}
.customer-filter-combo__list {
  position: absolute;
  z-index: var(--z-menu);
  inset-inline: 0;
  top: calc(100% + var(--space-1));
  max-block-size: 18rem;
  overflow: hidden;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-lg);
  background: var(--color-paper);
  box-shadow: var(--shadow-menu);
}
.customer-filter-combo__viewport {
  max-block-size: 18rem;
}
.customer-filter-combo__option {
  display: flex;
  align-items: center;
  min-block-size: 44px;
  padding: var(--space-2) var(--space-3);
  cursor: pointer;
  font-size: var(--text-sm);
}
.customer-filter-combo__option[data-highlighted] {
  background: var(--color-accent-wash);
}
.customer-filter-combo__option[aria-selected="true"] {
  color: var(--color-accent-strong);
  font-weight: 650;
}
.customer-filter-combo__empty {
  padding: var(--space-3);
  color: var(--color-muted);
  font-size: var(--text-xs);
}
</style>
