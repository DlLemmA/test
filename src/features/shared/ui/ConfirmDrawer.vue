<script setup lang="ts">
import AppDrawer from "./AppDrawer.vue";

defineProps<{
  open: boolean;
  title: string;
  message: string;
  confirmText: string;
  cancelText?: string;
}>();
const emit = defineEmits<{ "update:open": [value: boolean]; confirm: [] }>();
</script>

<template>
  <AppDrawer
    :open="open"
    :title="title"
    role="alertdialog"
    initial-focus=".drawer-actions .btn-secondary"
    @update:open="emit('update:open', $event)"
  >
    <div class="notice">{{ message }}</div>
    <div class="drawer-actions">
      <button type="button" class="btn-secondary" @click="emit('update:open', false)">
        {{ cancelText ?? "Отмена" }}
      </button>
      <button type="button" class="btn-danger-solid" @click="emit('confirm')">
        {{ confirmText }}
      </button>
    </div>
  </AppDrawer>
</template>

<style scoped>
/* Only the confirm drawer renders a notice; the drawer chrome itself is shared. */
.notice {
  border-radius: var(--radius-lg);
  padding: var(--space-3);
  font-size: 0.875rem;
  line-height: 1.25rem;
}
.drawer-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-3);
  margin-top: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-line);
}
</style>
