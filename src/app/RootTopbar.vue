<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import AccountSheet from "./AccountSheet.vue";

const accountOpen = ref(false);
</script>

<template>
  <header class="root-topbar">
    <RouterLink class="brand" :to="{ name: 'parcels' }" aria-label="На главную, посылки">
      <span class="brand-mark" aria-hidden="true">
        <AppIcon name="package" />
      </span>
      <span class="brand-text">
        <strong>Pindoчет</strong>
      </span>
    </RouterLink>
    <button
      id="accountBtn"
      type="button"
      class="avatar-btn"
      aria-label="Аккаунт"
      aria-haspopup="dialog"
      @click="accountOpen = true"
    >
      <span class="avatar-circle" aria-hidden="true">Я</span>
    </button>
  </header>
  <AccountSheet v-model:open="accountOpen" />
</template>

<style scoped>
.root-topbar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-block-size: calc(52px + env(safe-area-inset-top, 0px));
  padding: calc(env(safe-area-inset-top, 0px) + 4px) var(--space-2) 4px var(--space-4);
  border-bottom: 1px solid var(--color-line);
  background: var(--color-canvas);
  position: relative;
  z-index: var(--z-header);
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-inline-size: 0;
  min-block-size: 44px;
  margin-inline-start: calc(var(--space-1) * -1);
  padding: var(--space-1);
  border-radius: var(--radius-md);
  color: var(--color-ink);
  text-decoration: none;
}
.brand:active {
  background: var(--color-paper);
}
.brand-mark {
  flex: none;
  inline-size: 32px;
  block-size: 32px;
  display: grid;
  place-items: center;
  border: 1px solid var(--color-accent-line);
  border-radius: 9px;
  background: var(--color-accent-soft);
  color: var(--color-accent-strong);
}
.brand-mark :deep(.icon) {
  inline-size: 18px;
  block-size: 18px;
}
.brand-text {
  display: flex;
  min-inline-size: 0;
  flex-direction: column;
  line-height: 1.1;
}
.brand-text strong {
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: -0.02em;
  white-space: nowrap;
}
.avatar-btn {
  display: grid;
  place-items: center;
  inline-size: 44px;
  block-size: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-circle);
  background: transparent;
}
.avatar-btn:active {
  background: var(--color-paper);
}
.avatar-circle {
  display: grid;
  place-items: center;
  inline-size: 32px;
  block-size: 32px;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-circle);
  background: color-mix(in oklab, var(--color-line) 55%, var(--color-paper));
  color: var(--color-ink-soft);
  font-size: var(--text-sm);
  font-weight: 700;
}
</style>
