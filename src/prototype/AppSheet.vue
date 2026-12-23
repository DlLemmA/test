<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps<{
  open: boolean;
  labelledby: string;
}>();

const emit = defineEmits<{ (e: "close"): void }>();

const dialog = ref<HTMLDialogElement | null>(null);
let cleanupFallback: (() => void) | null = null;

function sync(open: boolean): void {
  const el = dialog.value;
  if (!el) return;
  if (open) {
    if (!el.open) el.showModal();
  } else if (el.open) {
    el.close();
  }
}

watch(
  () => props.open,
  (open) => sync(open),
  { flush: "post" },
);

onMounted(() => {
  const el = dialog.value;
  if (!el) return;
  sync(props.open);

  // closedby="any" is not supported in Safari yet. Without it a modal dialog
  // still closes on Esc/back gesture; this adds click-outside as progressive
  // enhancement for browsers without the attribute.
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    let pressedOutside = false;
    const isOutside = (event: PointerEvent): boolean => {
      const rect = el.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    const onDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const onUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) el.close();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    cleanupFallback = () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
    };
  }
});

onBeforeUnmount(() => {
  cleanupFallback?.();
  if (dialog.value?.open) dialog.value.close();
});
</script>

<template>
  <dialog
    ref="dialog"
    class="sheet"
    :aria-labelledby="labelledby"
    closedby="any"
    @close="emit('close')"
  >
    <div class="sheet-grabber" aria-hidden="true"></div>
    <div class="sheet-body">
      <slot />
    </div>
  </dialog>
</template>
