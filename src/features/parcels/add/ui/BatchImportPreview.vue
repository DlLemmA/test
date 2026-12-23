<script setup lang="ts">
// Numbered line check for pasted batch goods, plus the customer the required
// field assigns to the batch being added.
import { cny } from "@/core/utils";

export type BatchPreviewLine = {
  number: number;
  raw: string;
  row?: { name: string; quantity: number; priceCNY: number };
  error?: string;
  customerName: string;
};

defineProps<{
  preview: { lines: BatchPreviewLine[]; error?: string };
}>();
</script>

<template>
  <div class="batch-preview" aria-live="polite">
    <p class="batch-preview__title">Проверка строк</p>
    <ol class="batch-preview__lines">
      <li
        v-for="line in preview.lines"
        :key="line.number"
        class="batch-preview__line"
        :class="{ 'is-error': Boolean(line.error) }"
      >
        <span class="batch-preview__num">{{ line.number }}</span>
        <span class="batch-preview__raw">{{ line.raw }}</span>
        <span v-if="line.error" class="batch-preview__error">
          Строка {{ line.number }}: {{ line.error }}
        </span>
        <template v-else-if="line.row">
          <span class="batch-preview__ok">
            {{ line.row.name }} · {{ line.row.quantity }} × {{ cny(line.row.priceCNY) }}
          </span>
          <span class="batch-preview__customer" :class="{ 'is-missing': !line.customerName }">
            Заказчик: {{ line.customerName || "не выбран" }}
          </span>
        </template>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.batch-preview {
  margin-top: var(--space-2);
  padding: var(--space-2) var(--space-2-5);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
  background: var(--color-canvas);
}
.batch-preview__title {
  margin: 0 0 var(--space-1);
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-weight: 650;
}
.batch-preview__lines {
  margin: 0;
  padding: 0;
  list-style: none;
}
.batch-preview__line {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr);
  gap: 2px var(--space-2);
  padding: var(--space-1-5) 0;
  border-top: 1px solid var(--color-line);
  font-size: var(--text-xs);
}
.batch-preview__line:first-child {
  border-top: 0;
}
.batch-preview__num {
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}
.batch-preview__raw {
  overflow-wrap: anywhere;
}
.batch-preview__ok,
.batch-preview__error,
.batch-preview__customer {
  grid-column: 2;
}
.batch-preview__ok {
  color: var(--color-positive);
}
.batch-preview__customer {
  color: var(--color-muted);
  font-size: 12px;
  font-weight: 600;
}
.batch-preview__customer.is-missing {
  color: var(--color-accent-strong);
}
.batch-preview__error {
  color: var(--color-negative);
}
</style>
