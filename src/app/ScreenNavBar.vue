<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import { RouterLink } from "vue-router";
import AppIcon from "@/features/shared/ui/AppIcon.vue";

const props = withDefaults(
  defineProps<{
    title: string;
    backLabel?: string;
    backTo?: RouteLocationRaw;
    backId?: string;
    backIcon?: boolean;
  }>(),
  { backLabel: "Назад", backTo: undefined, backId: undefined, backIcon: true },
);
const emit = defineEmits<{ back: [] }>();
</script>

<template>
  <header class="screen-nav-bar">
    <div class="screen-nav-bar__side">
      <RouterLink
        v-if="props.backTo"
        :id="props.backId"
        class="screen-nav-bar__back"
        :to="props.backTo"
      >
        <AppIcon v-if="props.backIcon" name="chevronLeft" />
        <span>{{ props.backLabel }}</span>
      </RouterLink>
      <button
        v-else
        :id="props.backId"
        type="button"
        class="screen-nav-bar__back"
        @click="emit('back')"
      >
        <AppIcon v-if="props.backIcon" name="chevronLeft" />
        <span>{{ props.backLabel }}</span>
      </button>
    </div>
    <span class="screen-nav-bar__title">{{ props.title }}</span>
    <div class="screen-nav-bar__trailing">
      <slot name="trailing" />
    </div>
  </header>
</template>

<style scoped>
.screen-nav-bar {
  position: sticky;
  top: 0;
  z-index: var(--z-header);
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: var(--space-2);
  min-block-size: calc(44px + env(safe-area-inset-top, 0px));
  margin-inline: calc(var(--space-4) * -1);
  padding: env(safe-area-inset-top, 0px) var(--space-2) 0;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-canvas);
}
.screen-nav-bar__side {
  justify-self: start;
  min-inline-size: 0;
  max-inline-size: 100%;
}
.screen-nav-bar__back {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-inline-size: 100%;
  min-block-size: 44px;
  padding: 0 var(--space-2) 0 var(--space-1);
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-accent-strong);
  font-size: var(--text-lg);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}
.screen-nav-bar__back:active {
  background: var(--color-paper);
}
.screen-nav-bar__back span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.screen-nav-bar__back :deep(.icon) {
  flex: none;
  inline-size: 22px;
  block-size: 22px;
}
.screen-nav-bar__title {
  max-inline-size: 200px;
  overflow: hidden;
  color: var(--color-ink);
  font-size: var(--text-lg);
  font-weight: 600;
  letter-spacing: -0.01em;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.screen-nav-bar__trailing {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: var(--space-0-5);
}
</style>
