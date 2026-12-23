<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import AppSheet from "./AppSheet.vue";
import { tracksCount } from "./data";
import { itemsOfParcel } from "./store";

const props = defineProps<{ open: boolean; id: number }>();
const emit = defineEmits<{ (e: "close"): void; (e: "apply", lines: string[]): void }>();

const titleId = useId();
const text = ref("");
const error = ref("");
const total = computed(() =>
  itemsOfParcel(props.id).reduce((sum, item) => sum + item.quantity, 0),
);

function currentText(): string {
  return itemsOfParcel(props.id)
    .flatMap((item) =>
      Array.from({ length: item.quantity }, (_, index) => item.trackNumbers[index] ?? ""),
    )
    .join("\n");
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    text.value = currentText();
    error.value = "";
  },
  { immediate: true },
);

function lines(): string[] {
  return text.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function apply(): void {
  const parsed = lines();
  if (parsed.length !== total.value) {
    error.value =
      parsed.length === 0
        ? `Вставьте ${tracksCount(total.value)} — по одному в строке`
        : parsed.length < total.value
          ? `Не хватает треков: ${parsed.length} из ${total.value}. Нужно по одному на каждую единицу товара.`
          : `Лишние строки: ${parsed.length - total.value}. Нужно ровно ${tracksCount(total.value)}.`;
    return;
  }
  error.value = "";
  emit("apply", parsed);
}
</script>

<template>
  <AppSheet :open="open" :labelledby="titleId" @close="emit('close')">
    <h1 :id="titleId" class="sheet-title">Трек-номера списком</h1>
    <p class="sheet-desc">
      Одна строка — один трек. Порядок строк совпадает с порядком товаров и их штук.
    </p>
    <form class="stack gap-3 mt-4" novalidate @submit.prevent="apply">
      <div class="field">
        <label class="field-label" :for="`bulk-tracks-${id}`">Трек-номера</label>
        <textarea
          :id="`bulk-tracks-${id}`"
          v-model="text"
          class="textarea bulk-textarea"
          :class="{ invalid: error }"
          rows="6"
          :placeholder="`Трек-номер 1&#10;Трек-номер 2&#10;Трек-номер 3`"
          :aria-invalid="error ? 'true' : undefined"
          spellcheck="false"
          autocomplete="off"
          autofocus
          @input="error = ''"
        ></textarea>
        <p v-if="error" class="field-error" role="alert">{{ error }}</p>
        <p v-else class="field-hint">Строк: {{ lines().length }} из {{ total }}</p>
      </div>
      <div class="sheet-actions" style="margin-top: 0">
        <button type="submit" class="sheet-btn primary">Применить</button>
        <button type="button" class="sheet-btn" @click="emit('close')">Отмена</button>
      </div>
    </form>
  </AppSheet>
</template>

<style scoped>
.bulk-textarea {
  min-height: 150px;
  font-family: var(--mono);
  font-size: 16px;
  line-height: 1.5;
  text-transform: uppercase;
}
.bulk-textarea::placeholder {
  font-family: var(--font);
  text-transform: none;
  color: var(--text-3);
  opacity: 1;
}
</style>
