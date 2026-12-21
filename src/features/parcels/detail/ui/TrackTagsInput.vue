<script setup lang="ts">
import {
  TagsInputInput,
  TagsInputItem,
  TagsInputItemDelete,
  TagsInputItemText,
  TagsInputRoot,
} from "reka-ui";
import { nextTick, ref, watch } from "vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";

const props = defineProps<{
  itemId: number;
  itemName: string;
  tracks: string[];
  editable: boolean;
  disabled?: boolean;
  error?: string;
}>();

const emit = defineEmits<{
  commit: [next: string[]];
  duplicate: [];
  clearError: [];
}>();

const root = ref<HTMLElement | null>(null);
let lastAttempt = "";

function focusInput(): void {
  const inputNow =
    root.value?.querySelector<HTMLInputElement>("input") ??
    document.getElementById(`trackInput-${props.itemId}`);
  if (inputNow instanceof HTMLInputElement) inputNow.focus();
  void nextTick(() => {
    const input =
      root.value?.querySelector<HTMLInputElement>("input") ??
      document.getElementById(`trackInput-${props.itemId}`);
    if (input instanceof HTMLInputElement) input.focus();
  });
}

function onModelValue(value: unknown): void {
  const next = Array.isArray(value) ? value.map((entry) => String(entry)) : [];
  lastAttempt = next.length > props.tracks.length ? (next.at(-1) ?? "") : "";
  emit("commit", next);
  // Keep typing flow in the same row after Reka handles add/remove.
  focusInput();
}

function onInvalid(): void {
  lastAttempt = "";
  emit("duplicate");
  focusInput();
}

// Reka's Enter handler would add an empty tag and would not see the IME flag
// carried by the event, so trim and guard before it runs.
function onEnterCapture(event: KeyboardEvent): void {
  if (event.isComposing || event.keyCode === 229) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  const trimmed = target.value.trim();
  if (!trimmed) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  target.value = trimmed;
}

function onInputCapture(): void {
  emit("clearError");
}

watch(
  () => props.error,
  (message, previous) => {
    if (!message || message === previous || !lastAttempt) return;
    void Promise.resolve().then(() => {
      const input = root.value?.querySelector<HTMLInputElement>("input");
      if (!input) return;
      input.value = lastAttempt;
      input.focus();
      lastAttempt = "";
    });
  },
);
</script>

<template>
  <div
    v-if="editable"
    ref="root"
    class="field track-tags"
    :data-track-tags="itemId"
    @keydown.enter.capture="onEnterCapture"
    @input.capture="onInputCapture"
  >
    <label :id="`trackLabel-${itemId}`" class="track-tags__label" :for="`trackInput-${itemId}`">
      Трек-номера
    </label>
    <TagsInputRoot
      class="track-tags__field"
      :model-value="tracks"
      :duplicate="false"
      :disabled="disabled"
      delimiter=","
      :aria-labelledby="`trackLabel-${itemId}`"
      @update:model-value="onModelValue"
      @invalid="onInvalid"
    >
      <TagsInputItem
        v-for="(track, index) in tracks"
        :key="`${index}:${track}`"
        :value="track"
        class="track-chip"
        :data-track-tag="`${itemId}:${index}`"
      >
        <TagsInputItemText class="track-chip__code font-mono" />
        <TagsInputItemDelete
          class="track-chip__remove"
          :data-remove-track="`${itemId}:${index}`"
          :aria-label="`Удалить трек-номер ${track.trim() || index + 1} товара «${itemName}»`"
        >
          <AppIcon name="x" />
        </TagsInputItemDelete>
      </TagsInputItem>
      <TagsInputInput
        :id="`trackInput-${itemId}`"
        :name="`tracks-${itemId}`"
        class="track-add__input font-mono"
        placeholder="Введите или вставьте"
        enterkeyhint="done"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        :aria-invalid="error ? 'true' : 'false'"
        :aria-describedby="error ? `trackError-${itemId}` : undefined"
      />
    </TagsInputRoot>
  </div>
  <div v-else class="field track-tags track-tags--readonly" :data-track-tags="itemId">
    <span class="track-tags__label">Трек-номера</span>
    <ul class="track-tags__field" :aria-label="`Трек-номера товара «${itemName}»`">
      <li
        v-for="(track, index) in tracks"
        :key="`${index}:${track}`"
        class="track-chip"
        :data-track-tag="`${itemId}:${index}`"
      >
        <span class="track-chip__code font-mono">{{ track.trim() || "—" }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* Same control shell as .picker__control in the add step, reused for a field
   that holds several codes instead of one value. */
.track-tags {
  margin-block-start: var(--space-2);
}
.track-tags__label {
  color: var(--color-muted);
  font-size: var(--text-sm);
  font-weight: 600;
}
.track-tags__field {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-2);
  min-block-size: 44px;
  margin: 0;
  padding: var(--space-2-5) var(--space-3);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-lg);
  background: var(--color-paper);
  color: var(--color-ink);
}
.track-tags:focus-within .track-tags__field {
  border-color: var(--color-accent);
  box-shadow: 0 0 0 3px var(--color-accent-soft);
}
.track-tags--readonly .track-tags__field {
  min-block-size: 40px;
  border-color: var(--color-line);
}
.track-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-0-5);
  padding-inline: var(--space-2) var(--space-1);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-sm);
  background: var(--color-canvas);
}
.track-chip__code {
  padding: 0;
  color: var(--color-ink);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.track-chip__remove {
  position: relative;
  display: inline-grid;
  place-items: center;
  min-inline-size: 24px;
  min-block-size: 24px;
  padding: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-muted);
}
/* Keep the small visual × but give touch users the standard 44px target. */
.track-chip__remove::after {
  position: absolute;
  inset: -10px;
  content: "";
}
.track-chip__remove:hover:not(:disabled) {
  color: var(--color-negative);
  background: var(--color-negative-wash);
}
/* Override the global input rule: the shell above is the visible control. */
.track-add__input {
  flex: 1 1 10rem;
  min-inline-size: 6rem;
  min-block-size: 24px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: var(--color-ink);
  font-size: max(1rem, 1em);
}
.track-add__input:focus {
  border: 0;
  box-shadow: none;
}
.track-add__input::placeholder {
  color: var(--color-muted);
}
</style>
