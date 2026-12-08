<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import type { AppRoute } from "./router";

const route = useRoute();
const TAB_ROUTES = ["parcels", "add", "people"] as const;

const activeRoute = computed<AppRoute>(() => {
  const name = route.name as AppRoute;
  if (name === "parcel" || name === "receive") return "parcels";
  if (name === "customer") return "people";
  return name ?? "parcels";
});

const activeIndex = computed(() => {
  const index = TAB_ROUTES.indexOf(activeRoute.value as (typeof TAB_ROUTES)[number]);
  return index < 0 ? 0 : index;
});
</script>

<template>
  <div
    class="bottombar-wrap fixed bottom-[max(10px,env(safe-area-inset-bottom,0px))] left-[max(12px,env(safe-area-inset-left,0px))] right-[max(12px,env(safe-area-inset-right,0px))] z-[var(--z-nav)] mx-auto max-w-[42rem] [transform:translateZ(0)] will-change-transform"
  >
    <div
      class="pointer-events-none absolute inset-0 rounded-[var(--radius-nav)] shadow-dock"
      aria-hidden="true"
    ></div>
    <nav
      id="bottombar"
      class="bottombar relative flex items-center rounded-[var(--radius-nav)] px-2 py-1.5"
      aria-label="Основная навигация"
    >
      <span
        class="bottombar-active pointer-events-none absolute bottom-1.5 left-2 top-1.5 z-0 w-[calc((100%-16px)/3)] rounded-[var(--radius-nav-item)] bg-accent-soft"
        :style="{ '--active-index': activeIndex }"
        aria-hidden="true"
      ></span>
      <RouterLink
        class="bottombar-item relative z-1 flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav-item)] px-0.5 pb-[5px] pt-1.5 text-xs font-semibold tracking-tight text-ink-soft no-underline [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&.active_.icon]:text-accent [&.active]:text-accent-strong"
        :class="{ active: activeRoute === 'parcels' }"
        :to="{ name: 'parcels' }"
        :aria-current="activeRoute === 'parcels' ? 'page' : undefined"
      >
        <AppIcon name="package" class="size-5" />
        <span>Посылки</span>
      </RouterLink>
      <RouterLink
        class="bottombar-item relative z-1 flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav-item)] px-0.5 pb-[5px] pt-1.5 text-xs font-semibold tracking-tight text-ink-soft no-underline [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&.active_.icon]:text-accent [&.active]:text-accent-strong"
        :class="{ active: activeRoute === 'add' }"
        :to="{ name: 'add' }"
        :aria-current="activeRoute === 'add' ? 'page' : undefined"
      >
        <AppIcon name="plus" class="size-5" />
        <span>Создать</span>
      </RouterLink>
      <RouterLink
        class="bottombar-item relative z-1 flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-nav-item)] px-0.5 pb-[5px] pt-1.5 text-xs font-semibold tracking-tight text-ink-soft no-underline [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&.active_.icon]:text-accent [&.active]:text-accent-strong"
        :class="{ active: activeRoute === 'people' }"
        :to="{ name: 'people' }"
        :aria-current="activeRoute === 'people' ? 'page' : undefined"
      >
        <AppIcon name="users" class="size-5" />
        <span>Заказчики</span>
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped>
/* Glass dock. Safari clips an outer shadow on a backdrop-filtered element, so
   the shadow lives on a sibling layer in the template. */
.bottombar-wrap {
  pointer-events: none;
}
.bottombar {
  pointer-events: auto;
  border: 1px solid color-mix(in oklab, var(--color-line) 55%, transparent);
  background: linear-gradient(
    to bottom in oklab,
    color-mix(in oklab, var(--color-paper) 94%, transparent),
    color-mix(in oklab, var(--color-canvas) 88%, transparent)
  );
  -webkit-backdrop-filter: blur(30px) saturate(180%);
  backdrop-filter: blur(30px) saturate(180%);
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, var(--color-paper) 98%, transparent),
    inset 0 -1px 0 color-mix(in oklab, var(--color-accent) 10%, transparent),
    0 0 0 1px color-mix(in oklab, var(--color-line) 35%, transparent),
    0 6px 24px color-mix(in oklab, var(--color-ink) 10%, transparent),
    0 2px 6px color-mix(in oklab, var(--color-ink) 6%, transparent);
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .bottombar {
    background: var(--color-paper);
    box-shadow:
      0 0 0 1px var(--color-line),
      0 6px 24px color-mix(in oklab, var(--color-ink) 12%, transparent);
  }
}
/* One pill slides behind the labels. Keeping it below the links avoids the
   tap-target repaint that came from restyling the active anchor itself. */
.bottombar-active {
  background: linear-gradient(
    to bottom in oklab,
    color-mix(in oklab, var(--color-accent) 14%, transparent),
    color-mix(in oklab, var(--color-accent-soft) 70%, transparent)
  );
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, var(--color-accent) 30%, transparent),
    inset 0 -1px 0 color-mix(in oklab, var(--color-accent-line) 50%, transparent),
    0 2px 10px color-mix(in oklab, var(--color-accent) 18%, transparent),
    0 0 0 1px color-mix(in oklab, var(--color-accent-line) 60%, transparent);
  border: 1px solid color-mix(in oklab, var(--color-accent-line) 70%, transparent);
  transform: translateX(calc(var(--active-index, 0) * 100%));
}

@media (prefers-reduced-motion: no-preference) {
  .bottombar-active {
    transition: transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .bottombar-item:active {
    transform: scale(0.96);
    opacity: 0.85;
  }
  .bottombar-item:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
}
</style>
