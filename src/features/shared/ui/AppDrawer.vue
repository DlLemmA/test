<script setup lang="ts">
// Vue adapter for the app-level sheet contract: title + content + close.
// Reka owns focus, Escape, outside-press, scroll lock and swipe.
import { useTemplateRef } from "vue";
import {
  DrawerClose,
  DrawerContent,
  DrawerHandle,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerTitle,
  DrawerViewport,
  DrawerVirtualKeyboardProvider,
} from "reka-ui";
import AppIcon from "./AppIcon.vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    /** Scoped selector for the field that should open the iOS keyboard. */
    initialFocus?: string;
    role?: "dialog" | "alertdialog";
  }>(),
  { initialFocus: undefined, role: "dialog" },
);
const emit = defineEmits<{ "update:open": [value: boolean] }>();
const content = useTemplateRef<HTMLElement>("content");

/** Reka's default focus lands on the close button; focus the first field instead. */
function onOpenAutoFocus(event: Event): void {
  if (!props.initialFocus) return;
  const target = content.value?.querySelector<HTMLElement>(props.initialFocus);
  if (!target) return;
  event.preventDefault();
  // WebKit scrolls the document toward a focused field even while the sheet is
  // sliding in off-screen; preventScroll keeps that reveal from displacing it.
  target.focus({ preventScroll: true });
}
</script>

<template>
  <DrawerRoot :open="open" @update:open="emit('update:open', $event)">
    <DrawerVirtualKeyboardProvider>
      <DrawerPortal>
        <DrawerOverlay class="app-drawer-overlay" />
        <DrawerViewport class="app-drawer-viewport">
          <DrawerContent class="app-drawer-content" :role="role" @open-auto-focus="onOpenAutoFocus">
            <DrawerHandle class="drawer-handle" />
            <div class="drawer-header">
              <DrawerTitle>{{ title }}</DrawerTitle>
              <DrawerClose class="drawer-close" aria-label="Закрыть">
                <AppIcon name="x" />
              </DrawerClose>
            </div>
            <div ref="content" class="drawer-content">
              <slot />
            </div>
            <div v-if="$slots.footer" class="drawer-footer">
              <slot name="footer" />
            </div>
          </DrawerContent>
        </DrawerViewport>
      </DrawerPortal>
    </DrawerVirtualKeyboardProvider>
  </DrawerRoot>
</template>

<style scoped>
.app-drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-drawer);
  background: color-mix(in oklab, var(--color-ink) 45%, transparent);
}

@media (prefers-reduced-motion: no-preference) {
  .app-drawer-overlay[data-state="open"] {
    animation: app-drawer-fade-in 0.25s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .app-drawer-overlay[data-state="closed"] {
    animation: app-drawer-fade-out 0.25s cubic-bezier(0.22, 1, 0.36, 1);
  }
}

.app-drawer-content {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--z-overlay);
  width: 100%;
  max-width: 620px;
  max-height: 92dvh;
  margin: 0 auto;
  padding-inline: var(--space-4);
  padding-bottom: env(safe-area-inset-bottom);
  display: flex;
  flex-direction: column;
  background: var(--color-paper);
  border-radius: var(--radius-drawer) var(--radius-drawer) 0 0;
  box-shadow: 0 -8px 32px color-mix(in oklab, var(--color-ink) 16%, transparent);
  transform: translateY(var(--drawer-swipe-movement-y, 0px));
}

@media (prefers-reduced-motion: no-preference) {
  .app-drawer-content {
    transition: transform 0.45s cubic-bezier(0.32, 0.72, 0, 1);
  }

  .app-drawer-content[data-state="open"] {
    animation: app-drawer-slide-in 0.4s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .app-drawer-content[data-state="closed"] {
    animation: app-drawer-slide-out 0.3s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .app-drawer-content[data-swiping] {
    transition-duration: 0ms;
  }
}

@keyframes app-drawer-fade-in {
  from {
    opacity: 0;
  }
}

@keyframes app-drawer-fade-out {
  to {
    opacity: 0;
  }
}

@keyframes app-drawer-slide-in {
  from {
    translate: 0 100%;
  }
}

@keyframes app-drawer-slide-out {
  to {
    translate: 0 100%;
  }
}

/* Sheet chrome belongs to the drawer itself, not to each form inside it. */
.drawer-handle {
  flex-shrink: 0;
  display: flex;
  justify-content: center;
  padding: var(--space-3) 0 var(--space-2);
  cursor: grab;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.drawer-handle:active {
  cursor: grabbing;
}
.drawer-handle::after {
  content: "";
  width: 40px;
  height: 5px;
  background: var(--color-line-strong);
  border-radius: var(--radius-grab);
}
.drawer-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 0 var(--space-2);
}
.drawer-header h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  text-box: trim-both cap alphabetic;
}
.drawer-close {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  background: var(--color-accent-wash);
  color: var(--color-accent-strong);
  border-radius: var(--radius-pill);
  border: none;
  cursor: pointer;
}
.drawer-close:active {
  background: var(--color-accent-soft);
}
.drawer-content {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  padding: 0 0 var(--space-3);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
/* Reka's keyboard provider keeps the focused field in the visible band but
   cannot lift a control pinned to the sheet's bottom edge. Lift the footer
   instead; the 0px fallback matters before the first keyboard alignment. */
.drawer-footer {
  flex-shrink: 0;
  padding: var(--space-3) 0 calc(var(--space-3) + var(--drawer-keyboard-inset, 0px));
}
</style>
