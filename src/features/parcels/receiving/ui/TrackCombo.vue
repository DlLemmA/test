<script setup lang="ts">
// Vue shell around the TrackCombo mount seam.
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import type { ReceivingUnit } from "../model/Receiving";
import {
  mountTrackCombo,
  type TrackComboHandle,
  type TrackComboSnapshot,
} from "../TrackCombo";

const props = defineProps<{ units: readonly ReceivingUnit[]; selectedTrack: string | null }>();
const host = useTemplateRef<HTMLDivElement>("host");
let handle: TrackComboHandle | null = null;

onMounted(() => {
  if (!host.value) return;
  handle = mountTrackCombo(host.value, {
    units: props.units,
    selectedTrack: props.selectedTrack,
  });
});

onBeforeUnmount(() => {
  handle?.dispose();
  handle = null;
});

async function commit(): Promise<boolean> {
  return handle ? handle.commit() : false;
}

function focus(): void {
  handle?.focus();
}

function getSelectedTrack(): string | null {
  return handle?.selectedTrack() ?? null;
}

function snapshot(): TrackComboSnapshot {
  return (
    handle?.snapshot() ?? {
      units: props.units,
      selectedTrack: props.selectedTrack,
    }
  );
}

defineExpose({ commit, focus, selectedTrack: getSelectedTrack, snapshot });
</script>

<template>
  <div ref="host" />
</template>