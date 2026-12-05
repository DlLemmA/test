<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { receiveFlowScanner, receiveFlowStore } from "../ReceiveFlow";
import ReceiveFlowDialog from "./ReceiveFlowDialog.vue";

const route = useRoute();
const router = useRouter();
const parcelId = computed(() => Number(route.params.parcelId));
const scanner = receiveFlowScanner();

let leaving = false;
function leave(): void {
  if (leaving) return;
  leaving = true;
  const back = window.history.state?.back;
  const previous = typeof back === "string" ? back.split(/[?#]/u)[0] : "";
  if (previous === `/parcel/${parcelId.value}`) {
    router.back();
    return;
  }
  void router.replace({ name: "parcel", params: { parcelId: String(parcelId.value) } });
}
</script>

<template>
  <ReceiveFlowDialog
    :parcel-id="parcelId"
    :store="receiveFlowStore"
    :scanner="scanner"
    :on-complete="leave"
    :on-closed="leave"
  />
</template>
