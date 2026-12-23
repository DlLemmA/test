<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { nav, tabBarVisible, taskFooterVisible } from "./store";
import {
  activeVariant,
  activeVariantKey,
  cycleVariant,
  VARIANT_INFO,
} from "./variants";

const isDev = import.meta.env.DEV;
const visible = computed(() => isDev && nav.signedIn && activeVariantKey.value != null);
const info = computed(() => (activeVariantKey.value ? VARIANT_INFO[activeVariantKey.value] : null));
const placement = computed(() => {
  if (taskFooterVisible.value) return "above-footer";
  if (tabBarVisible.value) return "above-tabbar";
  return "plain";
});

function onKeydown(event: KeyboardEvent): void {
  if (!visible.value) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  const target = event.target as HTMLElement | null;
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (document.querySelector("dialog[open]")) return;
  event.preventDefault();
  cycleVariant(event.key === "ArrowRight" ? 1 : -1);
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div
    v-if="visible && info"
    class="variant-switcher"
    :class="`placement-${placement}`"
    role="group"
    aria-label="Вариант экрана, прототип"
  >
    <button
      type="button"
      class="vs-arrow"
      aria-label="Предыдущий вариант"
      @click="cycleVariant(-1)"
    >
      <ChevronLeft :size="20" :stroke-width="2.2" aria-hidden="true" />
    </button>
    <div class="vs-label" aria-live="polite">
      <span class="vs-kicker">Вариант</span>
      <b>{{ activeVariant }}</b>
      <span aria-hidden="true">·</span>
      <span class="vs-name">{{ info.names[activeVariant] }}</span>
    </div>
    <button
      type="button"
      class="vs-arrow"
      aria-label="Следующий вариант"
      @click="cycleVariant(1)"
    >
      <ChevronRight :size="20" :stroke-width="2.2" aria-hidden="true" />
    </button>
  </div>
</template>
