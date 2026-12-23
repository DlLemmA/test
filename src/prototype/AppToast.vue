<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { X } from "@lucide/vue";
import { dismissToast, pauseToast, resumeToast, runToastAction, toast } from "./store";

const host = ref<HTMLDivElement | null>(null);
const fallback = typeof HTMLElement !== "undefined" && !("popover" in HTMLElement.prototype);

watch(
  () => toast.value?.id,
  async (id) => {
    await nextTick();
    const el = host.value;
    if (!el || fallback) return;
    try {
      if (id) {
        if (!el.matches(":popover-open")) el.showPopover();
      } else if (el.matches(":popover-open")) {
        el.hidePopover();
      }
    } catch {
      // Popover API is unavailable or the element is disconnected; the toast
      // is still rendered in place.
    }
  },
  { flush: "post" },
);
</script>

<template>
  <div
    ref="host"
    class="toast-host"
    :class="{ 'is-fallback': fallback }"
    popover="manual"
    role="region"
    aria-label="Уведомления"
    @focusin="pauseToast"
    @focusout="resumeToast"
  >
    <div
      v-if="toast"
      :key="toast.id"
      class="toast"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <span class="toast-message">{{ toast.message }}</span>
      <button v-if="toast.actionLabel" type="button" class="toast-action" @click="runToastAction">
        {{ toast.actionLabel }}
      </button>
      <button
        type="button"
        class="toast-close"
        aria-label="Закрыть уведомление"
        @click="dismissToast"
      >
        <X :size="18" :stroke-width="2" />
      </button>
    </div>
  </div>
</template>
