<script setup lang="ts">
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxRoot,
  ComboboxViewport,
} from "reka-ui";
import { ref } from "vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import type { TrackOption } from "../useReceivingFlow";

const props = defineProps<{
  options: readonly TrackOption[];
  disabled?: boolean;
  inputId?: string;
}>();

const emit = defineEmits<{
  select: [option: TrackOption];
  submit: [query: string];
}>();

const search = ref("");
const input = ref<InstanceType<typeof ComboboxInput> | null>(null);

function displayValue(value: unknown): string {
  return props.options.find((option) => option.key === value)?.track ?? "";
}

function onSelect(option: TrackOption): void {
  search.value = "";
  emit("select", option);
}

function onSubmit(): void {
  const query = search.value.trim();
  if (!query) {
    input.value?.$el?.focus();
    return;
  }
  emit("submit", query);
  search.value = "";
}

function focus(): void {
  input.value?.$el?.focus();
}

defineExpose({ focus });
</script>

<template>
  <form class="track-combobox" @submit.prevent="onSubmit">
    <ComboboxRoot :disabled="disabled" open-on-focus open-on-click>
      <ComboboxAnchor class="track-combobox__anchor">
        <ComboboxInput
          :id="inputId"
          ref="input"
          v-model="search"
          :display-value="displayValue"
          class="track-combobox__input"
          placeholder="Выберите или введите трек"
          aria-label="Трек-номер"
          autocomplete="off"
        />
        <button
          type="submit"
          class="btn-icon track-combobox__submit"
          aria-label="Найти трек"
          :disabled="disabled"
        >
          <AppIcon name="arrowRight" />
        </button>
      </ComboboxAnchor>
      <ComboboxContent class="track-combobox__content" position="inline">
        <ComboboxViewport class="track-combobox__viewport">
          <ComboboxEmpty class="track-combobox__empty"> Нет подходящих треков </ComboboxEmpty>
          <ComboboxItem
            v-for="option in options"
            :key="option.key"
            :value="option.key"
            :text-value="option.search"
            class="track-combobox__item"
            @select="onSelect(option)"
          >
            <span class="track-combobox__track">{{ option.track }}</span>
            <span class="track-combobox__meta">{{ option.title }} · {{ option.detail }}</span>
          </ComboboxItem>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxRoot>
  </form>
</template>

<style scoped>
.track-combobox {
  position: relative;
}
.track-combobox__anchor {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.track-combobox__input {
  flex: 1;
  min-width: 0;
  font-family: var(--font-mono);
  font-size: 16px;
  letter-spacing: -0.02em;
}
.track-combobox__submit {
  flex: none;
  border: 1px solid var(--color-line-strong);
  background: var(--color-paper);
  color: var(--color-ink);
}
.track-combobox__content {
  position: absolute;
  z-index: var(--z-menu);
  top: calc(100% + var(--space-1));
  right: 0;
  left: 0;
  max-height: 18rem;
  overflow: hidden;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-lg);
  background: var(--color-paper);
  box-shadow: var(--shadow-menu);
}
.track-combobox__viewport {
  max-height: 18rem;
}
.track-combobox__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 44px;
  padding: var(--space-2) var(--space-3);
  cursor: pointer;
}
.track-combobox__item[data-highlighted] {
  background: var(--color-accent-wash);
}
.track-combobox__track {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  font-weight: 600;
  letter-spacing: -0.02em;
}
.track-combobox__meta,
.track-combobox__empty {
  color: var(--color-muted);
  font-size: var(--text-xs);
}
.track-combobox__empty {
  padding: var(--space-3);
}
</style>
