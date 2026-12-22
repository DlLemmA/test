<script setup lang="ts">
// Shared receipt shell: one uniform canvas surface, a bounded outline, a
// header slot, a collapsible body slot and a dashed settlement footer.
withDefaults(
  defineProps<{
    caption?: string;
    folded?: boolean;
  }>(),
  { caption: "", folded: false },
);
</script>

<template>
  <section class="receipt-card" :class="{ 'is-folded': folded }">
    <header class="receipt-card__head">
      <slot name="header" />
    </header>
    <div class="receipt-card__body">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="receipt-card__footer">
      <div v-if="caption" class="receipt-card__caption">{{ caption }}</div>
      <slot name="footer" />
    </footer>
  </section>
</template>

<style scoped>
/* The receipt is the same warm canvas as the page: no white sheet, just a
   hairline boundary and a dashed tear-off footer. */
.receipt-card {
  overflow: hidden;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-lg);
  background: var(--color-canvas);
  box-shadow: var(--shadow-card);
}
.receipt-card__head {
  border-bottom: 1px solid var(--color-line);
  padding: var(--space-2-5) var(--space-3);
}
.receipt-card.is-folded .receipt-card__head {
  border-bottom-color: transparent;
}
.receipt-card__footer {
  border-top: 1px dashed var(--color-line-strong);
  padding: var(--space-2) var(--space-3) var(--space-2-5);
}
.receipt-card__caption {
  padding-bottom: var(--space-1);
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
</style>
