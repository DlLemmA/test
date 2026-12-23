<script setup lang="ts">
import { useId } from "vue";
import AppSheet from "./AppSheet.vue";

withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message?: string;
    confirmLabel: string;
    cancelLabel?: string;
    destructive?: boolean;
  }>(),
  { cancelLabel: "Отмена", destructive: false, message: undefined },
);

const emit = defineEmits<{
  (e: "confirm"): void;
  (e: "cancel"): void;
}>();

const titleId = useId();
</script>

<template>
  <AppSheet :open="open" :labelledby="titleId" @close="emit('cancel')">
    <h1 :id="titleId" class="sheet-title">{{ title }}</h1>
    <p v-if="message" class="sheet-desc">{{ message }}</p>
    <div class="sheet-actions">
      <button
        type="button"
        class="sheet-btn"
        :class="destructive ? 'danger' : 'primary'"
        @click="emit('confirm')"
      >
        {{ confirmLabel }}
      </button>
      <button type="button" class="sheet-btn" autofocus @click="emit('cancel')">
        {{ cancelLabel }}
      </button>
    </div>
  </AppSheet>
</template>
