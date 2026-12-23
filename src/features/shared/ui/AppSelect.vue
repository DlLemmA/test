<script setup lang="ts" generic="T extends string | number">
// Shared Reka UI select. Replaces native <select> for parcel, unit and
// per-item customer choices. Styles stay unscoped because Reka portals content
// to <body> and drops scoped attributes on its roots.
import {
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from "reka-ui";
import AppIcon from "./AppIcon.vue";

type Option = { value: T; label: string };

const props = withDefaults(
  defineProps<{
    modelValue: T;
    options: readonly Option[];
    placeholder?: string;
    ariaLabel?: string;
    id?: string;
    focusKey?: string;
    disabled?: boolean;
  }>(),
  {
    placeholder: "Выберите",
    ariaLabel: undefined,
    id: undefined,
    focusKey: undefined,
    disabled: false,
  },
);

const emit = defineEmits<{ "update:modelValue": [value: T] }>();

function onUpdate(value: unknown): void {
  if (typeof value === "string" || typeof value === "number") {
    emit("update:modelValue", value as T);
  }
}
</script>

<template>
  <div class="app-select">
    <SelectRoot
      :model-value="props.modelValue"
      :disabled="props.disabled"
      @update:model-value="onUpdate"
    >
      <SelectTrigger
        :id="props.id"
        class="app-select__trigger"
        :data-add-focus="props.focusKey"
        :aria-label="props.ariaLabel"
      >
        <SelectValue :placeholder="props.placeholder" />
        <span class="app-select__caret" aria-hidden="true" />
      </SelectTrigger>
      <SelectPortal>
        <SelectContent class="app-select__content" position="popper" align="start" :side-offset="4">
          <SelectViewport class="app-select__viewport">
            <SelectItem
              v-for="option in props.options"
              :key="String(option.value)"
              :value="option.value"
              class="app-select__item"
            >
              <SelectItemIndicator class="app-select__indicator">
                <AppIcon name="check" />
              </SelectItemIndicator>
              <SelectItemText>{{ option.label }}</SelectItemText>
            </SelectItem>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  </div>
</template>

<style>
.app-select {
  position: relative;
  display: flex;
  min-inline-size: 0;
  inline-size: 100%;
}
.app-select__trigger {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  inline-size: 100%;
  min-inline-size: 0;
  min-block-size: 48px;
  padding: 10px 38px 10px 12px;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-lg);
  background: var(--color-paper);
  color: var(--color-ink);
  font-family: var(--font-sans);
  font-size: 16px;
  font-weight: 400;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
}
.app-select__trigger > span:first-child {
  overflow: hidden;
  min-inline-size: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-select__trigger[data-placeholder] {
  color: var(--color-muted);
}
.app-select__trigger:hover:not(:disabled) {
  border-color: var(--color-accent-line);
}
.app-select__trigger:focus-visible {
  outline: none;
  border-color: var(--color-accent);
  box-shadow: 0 0 0 3px var(--color-accent-soft);
}
.app-select__trigger[data-state="open"] {
  border-color: var(--color-accent);
}
.app-select__caret {
  position: absolute;
  inset-inline-end: 15px;
  top: 50%;
  inline-size: 8px;
  block-size: 8px;
  border-inline-end: 2px solid var(--color-muted);
  border-block-end: 2px solid var(--color-muted);
  transform: translateY(-65%) rotate(45deg);
  pointer-events: none;
}
.app-select__trigger[data-state="open"] .app-select__caret {
  border-color: var(--color-accent-strong);
}
.app-select__content {
  z-index: var(--z-menu);
  max-block-size: var(--reka-select-content-available-height, 280px);
  min-inline-size: var(--reka-select-trigger-width, 180px);
  max-inline-size: calc(100vw - 24px);
  overflow: hidden;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-lg);
  background: var(--color-paper);
  box-shadow: var(--shadow-menu);
}
.app-select__viewport {
  padding: var(--space-1);
  overflow-y: auto;
  max-block-size: inherit;
}
.app-select__item {
  position: relative;
  display: flex;
  align-items: center;
  min-block-size: 44px;
  padding: var(--space-2) var(--space-2-5) var(--space-2) 34px;
  border-radius: var(--radius-sm);
  color: var(--color-ink);
  font-size: var(--text-base);
  line-height: 1.35;
  cursor: pointer;
  outline: none;
  user-select: none;
}
.app-select__item[data-highlighted] {
  background: var(--color-accent-wash);
}
.app-select__item[data-state="checked"] {
  color: var(--color-accent-strong);
  font-weight: 600;
}
.app-select__indicator {
  position: absolute;
  inset-inline-start: 10px;
  top: 50%;
  display: grid;
  place-items: center;
  inline-size: 16px;
  block-size: 16px;
  color: var(--color-accent);
  transform: translateY(-50%);
}
.app-select__indicator .icon {
  inline-size: 16px;
  block-size: 16px;
}
@media (prefers-reduced-motion: no-preference) {
  .app-select__trigger {
    transition:
      border-color var(--motion-base) var(--ease-standard),
      box-shadow var(--motion-base) var(--ease-standard);
  }
}
</style>
