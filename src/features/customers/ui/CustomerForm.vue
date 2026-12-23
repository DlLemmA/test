<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { useMutation, useQueryCache } from "@pinia/colada";
import { parseForm, ValidationError } from "@/core/validation";
import { customerKeys } from "@/core/queryKeys";
import AppDrawer from "@/features/shared/ui/AppDrawer.vue";
import { customerService } from "@/features/shared/wiring";
import { CustomerCreateSchema, type Customer } from "@/features/customers/kernel/domain";

const props = defineProps<{ open: boolean; customer?: Customer; isNew: boolean }>();
const emit = defineEmits<{ "update:open": [value: boolean]; saved: [] }>();
const queryCache = useQueryCache();

const title = computed(() => (props.isNew ? "Новый заказчик" : "Редактировать заказчика"));
const name = ref("");
const autoPaid = ref(false);
const fieldError = ref("");
const saveError = ref("");
const nameInput = useTemplateRef<HTMLInputElement>("nameInput");
const errorEl = useTemplateRef<HTMLDivElement>("errorEl");

const { mutateAsync: saveCustomer, isLoading: saving } = useMutation({
  mutation: (input: { name: string; autoPaid: boolean }) =>
    props.isNew
      ? customerService.createCustomer(input)
      : customerService.updateCustomer(props.customer!.id, input),
  onSuccess: () => queryCache.invalidateQueries({ key: customerKeys.list() }),
});

// One component instance serves "add" and every "edit", so its draft has to
// be reset from the current props each time the drawer opens.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    name.value = props.customer?.name ?? "";
    autoPaid.value = props.customer?.autoPaid ?? false;
    fieldError.value = "";
    saveError.value = "";
  },
  { immediate: true },
);

function showFieldError(message: string): void {
  saveError.value = "";
  fieldError.value = message;
  nameInput.value?.focus();
}

function clearError(): void {
  fieldError.value = "";
  saveError.value = "";
}

function showSaveError(message: string): void {
  fieldError.value = "";
  saveError.value = message;
  void nextTick(() => errorEl.value?.focus());
}

async function submit(): Promise<void> {
  if (saving.value) return;
  const draft = parseForm(CustomerCreateSchema, { name: name.value, autoPaid: autoPaid.value });
  if (!draft.ok) {
    showFieldError(draft.fieldErrors.name ?? draft.message);
    return;
  }

  fieldError.value = "";
  saveError.value = "";
  try {
    await saveCustomer(draft.value);
    emit("saved");
  } catch (cause) {
    if (cause instanceof ValidationError) showFieldError(cause.message);
    else
      showSaveError("Не удалось сохранить заказчика. Проверьте соединение и попробуйте ещё раз.");
  }
}
</script>

<template>
  <AppDrawer
    :open="open"
    :title="title"
    initial-focus="#customerName"
    @update:open="emit('update:open', $event)"
  >
    <form
      id="customerForm"
      novalidate
      :aria-label="title"
      data-reka-swipe-ignore
      @submit.prevent="submit"
    >
      <div class="field">
        <label for="customerName">Имя *</label>
        <input
          id="customerName"
          ref="nameInput"
          v-model="name"
          name="name"
          type="text"
          required
          autocomplete="name"
          autofocus
          enterkeyhint="done"
          aria-describedby="customerNameError"
          :aria-invalid="fieldError ? 'true' : undefined"
          placeholder="Иван"
          @input="clearError"
          @change="clearError"
        />
        <span id="customerNameError" class="field-error" :hidden="!fieldError">{{
          fieldError
        }}</span>
        <div v-if="saveError" ref="errorEl" class="inline-error" role="alert" tabindex="-1">
          <span>{{ saveError }}</span>
          <button type="button" class="text-btn" :disabled="saving" @click="submit">
            Повторить
          </button>
        </div>
      </div>
      <div class="field field-check">
        <input id="customerAutoPaid" v-model="autoPaid" name="auto_paid" type="checkbox" />
        <label for="customerAutoPaid">Автооплата (долг не считается)</label>
      </div>
      <div class="form-actions">
        <button type="submit" class="btn-primary w-full" :disabled="saving">
          {{ saving ? "Сохраняем…" : isNew ? "Добавить" : "Сохранить" }}
        </button>
      </div>
    </form>
  </AppDrawer>
</template>

<style scoped>
.field-check {
  display: flex;
  align-items: center;
  gap: var(--space-2-5);
}
.field-check input {
  width: 20px;
  min-height: 0;
  padding: 0;
  border-radius: var(--radius-control);
  accent-color: var(--color-accent);
}
.field-check label {
  margin: 0;
  font-weight: 600;
}
#customerName[aria-invalid="true"] {
  border-color: var(--color-negative);
  background: var(--color-negative-wash);
}
</style>
