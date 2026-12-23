<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from "vue";
import AppDrawer from "@/features/shared/ui/AppDrawer.vue";
import type { Parcel, ParcelUpdateInput } from "@/features/parcels/kernel/domain";
import { parcelEditDraft } from "@/features/parcels/kernel/presentation/detailFormDrafts";
import type { FormSaveResult } from "../useParcelDetail";

const props = defineProps<{
  open: boolean;
  parcel: Parcel;
  save(input: ParcelUpdateInput): Promise<FormSaveResult>;
}>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const name = ref("");
const comment = ref("");
const boxWeightG = ref("");
const shippingCostBYN = ref("");
const saving = ref(false);
const error = ref("");
const fieldErrors = ref<Record<string, string>>({});
const errorEl = useTemplateRef<HTMLDivElement>("errorEl");

function showError(message: string): void {
  error.value = message;
  void nextTick(() => errorEl.value?.focus());
}

function clearError(): void {
  error.value = "";
  fieldErrors.value = {};
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    name.value = props.parcel.name ?? "";
    comment.value = props.parcel.comment ?? "";
    boxWeightG.value = props.parcel.boxWeightG == null ? "" : String(props.parcel.boxWeightG);
    shippingCostBYN.value =
      props.parcel.shippingCostBYN == null ? "" : String(props.parcel.shippingCostBYN);
    error.value = "";
    fieldErrors.value = {};
  },
  { immediate: true },
);

async function submit(): Promise<void> {
  if (saving.value) return;
  const draft = parcelEditDraft({
    name: name.value,
    comment: comment.value,
    boxWeightG: boxWeightG.value,
    shippingCostBYN: shippingCostBYN.value,
  });
  if (!draft.ok) {
    fieldErrors.value = draft.fieldErrors;
    showError(draft.message);
    return;
  }

  saving.value = true;
  clearError();
  try {
    const result = await props.save(draft.value);
    if (!result.ok) showError(result.message);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppDrawer
    :open="open"
    title="Редактировать посылку"
    initial-focus="#parcelName"
    @update:open="emit('update:open', $event)"
  >
    <form id="parcelForm" novalidate @submit.prevent="submit" @input="clearError">
      <div v-if="error" ref="errorEl" class="inline-error" role="alert" tabindex="-1">
        <span>{{ error }}</span>
        <button type="button" class="text-btn" :disabled="saving" @click="submit">Повторить</button>
      </div>
      <div class="field">
        <label for="parcelName">Название посылки</label>
        <input
          id="parcelName"
          v-model="name"
          name="name"
          :aria-invalid="fieldErrors.name ? 'true' : undefined"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="sentences"
          enterkeyhint="next"
          placeholder="Например: Посылка из PDD #5"
        />
      </div>
      <div class="field">
        <label for="parcelCommentInput">Комментарий</label>
        <textarea
          id="parcelCommentInput"
          v-model="comment"
          name="comment"
          :aria-invalid="fieldErrors.comment ? 'true' : undefined"
          rows="8"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="sentences"
          spellcheck="false"
          enterkeyhint="done"
          placeholder="Заметки, долги, пожелания — что угодно, кроме самих товаров"
        />
      </div>
      <div class="field">
        <label for="parcelBoxWeight">Вес посылки, г</label>
        <input
          id="parcelBoxWeight"
          v-model="boxWeightG"
          name="boxWeightG"
          :aria-invalid="fieldErrors.boxWeightG ? 'true' : undefined"
          type="number"
          inputmode="numeric"
          min="0"
          step="1"
          autocomplete="off"
          enterkeyhint="next"
          placeholder="Например, 600"
        />
      </div>
      <div class="field">
        <label for="parcelCost">Стоимость доставки (BYN)</label>
        <input
          id="parcelCost"
          v-model="shippingCostBYN"
          name="shippingCostBYN"
          :aria-invalid="fieldErrors.shippingCostBYN ? 'true' : undefined"
          type="number"
          inputmode="decimal"
          min="0"
          step="0.01"
          autocomplete="off"
          enterkeyhint="done"
          placeholder="Стоимость доставки карго"
        />
      </div>
    </form>
    <template #footer>
      <button
        id="parcelFormSubmit"
        form="parcelForm"
        type="submit"
        class="btn-primary w-full"
        :disabled="saving"
      >
        {{ saving ? "Сохраняем…" : "Сохранить" }}
      </button>
    </template>
  </AppDrawer>
</template>
