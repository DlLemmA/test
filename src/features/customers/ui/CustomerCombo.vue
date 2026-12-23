<script setup lang="ts">
// Customer combobox built on reka-ui: selecting an existing customer, typing
// a filter and creating a missing customer share one accessible control.
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxRoot,
  ComboboxViewport,
} from "reka-ui";
import { computed, ref, useTemplateRef, watch } from "vue";
import { toastState } from "@/core/state";
import { ValidationError } from "@/core/validation";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import { customerService } from "@/features/shared/wiring";
import { customerNameSchema, type Customer } from "../kernel/domain";
import {
  customerKey,
  customerLabel,
  findCustomerByName,
  rankCustomers,
} from "../kernel/presentation/CustomerPresentation";

const CREATE_KEY = "__create_customer__";

const props = withDefaults(
  defineProps<{
    customers: readonly Customer[];
    label?: string;
    required?: boolean;
    placeholder?: string;
  }>(),
  {
    label: "Заказчик",
    required: false,
    placeholder: "Выберите или создайте",
  },
);
const customerId = defineModel<number | null>({ required: true });
const emit = defineEmits<{ "customer-created": [customer: Customer] }>();

const input = useTemplateRef<InstanceType<typeof ComboboxInput>>("input");
const search = ref("");
const query = ref("");
const open = ref(false);
const error = ref("");
let pendingCommit: Promise<boolean> | null = null;

const selectedCustomer = computed(
  () => props.customers.find((customer) => customer.id === customerId.value) ?? null,
);
const selectedKey = computed(() => (customerId.value === null ? "" : String(customerId.value)));
const options = computed(() => rankCustomers([...props.customers], query.value));
const createName = computed(() => {
  const name = query.value.trim();
  if (!name || findCustomerByName([...props.customers], name)) return "";
  return name;
});
const errorId = "customerComboError";

watch(
  () => customerId.value,
  (id) => {
    if (id === null) {
      if (!open.value) search.value = "";
      return;
    }
    const customer = props.customers.find((entry) => entry.id === id);
    if (customer) search.value = customerLabel(customer);
  },
  { immediate: true },
);

watch(
  () => props.customers,
  (customers) => {
    if (customerId.value === null) return;
    const customer = customers.find((entry) => entry.id === customerId.value);
    if (customer) search.value = customerLabel(customer);
  },
);

watch(open, (isOpen) => {
  if (!isOpen) return;
  const customer = selectedCustomer.value;
  query.value =
    customer && customerKey(search.value) === customerKey(customerLabel(customer))
      ? ""
      : search.value;
});

function focus(): void {
  input.value?.$el?.focus();
}

function clearError(): void {
  error.value = "";
}

function showError(message: string): void {
  error.value = message;
  focus();
}

function chooseCustomer(customer: Customer): void {
  customerId.value = customer.id;
  search.value = customerLabel(customer);
  query.value = "";
  clearError();
  open.value = false;
}

function onSearchInput(value: string): void {
  search.value = value;
  query.value = value;
  clearError();
  const selected = selectedCustomer.value;
  if (selected && customerKey(value) !== customerKey(customerLabel(selected))) {
    customerId.value = null;
  }
}

function onAnchorClick(event: MouseEvent): void {
  if (event.target instanceof HTMLInputElement) return;
  focus();
}

function onCustomerSelect(customer: Customer, event: Event): void {
  event.preventDefault();
  chooseCustomer(customer);
}

function onCreateSelect(event: Event): void {
  event.preventDefault();
  void commit();
}

async function runCommit(): Promise<boolean> {
  const parsedName = customerNameSchema.safeParse(search.value);
  if (!parsedName.success) {
    showError(parsedName.error.issues[0]?.message ?? "Укажите заказчика");
    return false;
  }
  const name = parsedName.data;
  const existing = findCustomerByName([...props.customers], name);
  if (existing) {
    chooseCustomer(existing);
    return true;
  }
  try {
    const customer = await customerService.createCustomer({ name, autoPaid: false });
    emit("customer-created", customer);
    chooseCustomer(customer);
    toastState.add({ message: `Заказчик «${customer.name}» добавлен`, type: "success" });
    return true;
  } catch (err) {
    showError(err instanceof ValidationError ? err.message : "Не удалось создать заказчика");
    return false;
  }
}

/** Commit the typed value: pick an existing customer or create a new one. */
function commit(): Promise<boolean> {
  if (!pendingCommit) {
    pendingCommit = runCommit().finally(() => {
      pendingCommit = null;
    });
  }
  return pendingCommit;
}

/** Clear the typed value and any inline error for the next batch. */
function reset(): void {
  search.value = "";
  query.value = "";
  error.value = "";
  open.value = false;
}

/** Typed text, so callers can distinguish an empty field from a missing pick. */
function text(): string {
  return search.value;
}

defineExpose({ commit, focus, text, reset });
</script>

<template>
  <div class="field customer-combo" id="customerCombo">
    <label for="customerComboInput">
      {{ props.label }}<span v-if="props.required" aria-hidden="true"> *</span>
    </label>
    <ComboboxRoot
      v-model:open="open"
      :model-value="selectedKey"
      :reset-search-term-on-blur="false"
      :reset-search-term-on-select="false"
      ignore-filter
      open-on-focus
      open-on-click
    >
      <ComboboxAnchor class="picker" @click="onAnchorClick">
        <ComboboxInput
          id="customerComboInput"
          ref="input"
          :model-value="search"
          class="picker__control"
          :placeholder="props.placeholder"
          autocomplete="off"
          :aria-required="props.required ? 'true' : undefined"
          :aria-invalid="error ? 'true' : undefined"
          :aria-describedby="error ? errorId : undefined"
          @update:model-value="onSearchInput"
        />
        <span class="picker__caret" aria-hidden="true" />
      </ComboboxAnchor>
      <ComboboxContent class="customer-combo__list" position="inline">
        <ComboboxViewport class="customer-combo__viewport">
          <ComboboxEmpty class="customer-combo__empty">Нет заказчиков</ComboboxEmpty>
          <ComboboxItem
            v-for="customer in options"
            :key="customer.id"
            :value="String(customer.id)"
            :text-value="customerLabel(customer)"
            class="customer-combo__option"
            :data-customer-id="customer.id"
            @select="onCustomerSelect(customer, $event)"
          >
            {{ customerLabel(customer) }}
          </ComboboxItem>
          <ComboboxItem
            v-if="createName"
            :value="CREATE_KEY"
            :text-value="`Создать «${createName}»`"
            class="customer-combo__option customer-combo__option--create"
            data-create="true"
            @select="onCreateSelect"
          >
            <AppIcon name="plus" /> Создать «{{ createName }}»
          </ComboboxItem>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxRoot>
    <span v-if="error" :id="errorId" class="customer-combo__error" role="alert">{{ error }}</span>
  </div>
</template>
