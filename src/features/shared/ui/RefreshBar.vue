<template>
  <div class="detail-refresh-bar" role="progressbar" aria-label="Обновление данных" />
</template>

<style scoped>
/* Refetch progress is an overlay: it must not add height or move the scroller. */
.detail-refresh-bar {
  position: fixed;
  z-index: var(--z-drawer);
  inset-block-start: 0;
  inset-inline: 0;
  block-size: 2px;
  overflow: hidden;
  background: var(--color-accent-line);
  pointer-events: none;
}
.detail-refresh-bar::after {
  content: "";
  position: absolute;
  inset-block: 0;
  inline-size: 35%;
  background: var(--color-accent);
  animation: detail-refresh-sweep 900ms ease-in-out infinite;
}
@keyframes detail-refresh-sweep {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(300%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .detail-refresh-bar::after {
    inline-size: 100%;
    animation: none;
    opacity: 0.5;
  }
}
</style>
