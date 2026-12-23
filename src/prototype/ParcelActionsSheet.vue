<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from "vue";
import { ArrowLeftRight, ChevronRight, Copy, Pencil, Trash2, Undo2 } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import {
  cancelShipmentRequest,
  copyParcelTracks,
  deleteParcel,
  parcelById,
} from "./store";

const props = withDefaults(
  defineProps<{
    open: boolean;
    parcelId: number | null;
    context: "list" | "detail";
    startConfirm?: boolean;
  }>(),
  { startConfirm: false },
);

const emit = defineEmits<{
  (e: "close"): void;
  (e: "open-parcel"): void;
  (e: "edit-note"): void;
  (e: "reassign"): void;
  (e: "deleted"): void;
}>();

const titleId = useId();
const confirming = ref(false);
const cancelButton = ref<HTMLButtonElement | null>(null);
const parcel = computed(() => (props.parcelId != null ? parcelById(props.parcelId) : undefined));

watch(
  () => props.open,
  (open) => {
    if (open) confirming.value = props.startConfirm;
  },
  { flush: "post" },
);

watch(confirming, async (value) => {
  if (value) {
    await nextTick();
    cancelButton.value?.focus();
  }
});

async function copyTracks(): Promise<void> {
  const id = props.parcelId;
  if (id == null) return;
  emit("close");
  await nextTick();
  await copyParcelTracks(id);
}

function openParcel(): void {
  emit("close");
  emit("open-parcel");
}

function editNote(): void {
  emit("close");
  emit("edit-note");
}

function openReassign(): void {
  emit("close");
  emit("reassign");
}

function cancelRequest(): void {
  const id = props.parcelId;
  if (id == null) return;
  cancelShipmentRequest(id);
  emit("close");
}

function confirmDelete(): void {
  const id = props.parcelId;
  if (id == null) return;
  deleteParcel(id);
  emit("close");
  emit("deleted");
}
</script>

<template>
  <AppSheet :open="open" :labelledby="titleId" @close="emit('close')">
    <template v-if="confirming">
      <h1 :id="titleId" class="sheet-title">Удалить посылку №{{ parcelId }}?</h1>
      <p class="sheet-desc">
        Товары, треки и оплаты внутри неё исчезнут. Сразу после удаления действие можно отменить.
      </p>
      <div class="sheet-actions">
        <button type="button" class="sheet-btn danger" @click="confirmDelete">
          Удалить посылку
        </button>
        <button ref="cancelButton" type="button" class="sheet-btn" @click="confirming = false">
          Отмена
        </button>
      </div>
    </template>
    <template v-else>
      <h1 :id="titleId" class="sheet-title">Посылка №{{ parcelId }}</h1>
      <p class="sheet-desc">Выберите действие. Его можно отменить сразу после применения.</p>
      <div class="menu-list">
        <button
          v-if="context === 'list'"
          type="button"
          class="menu-row"
          autofocus
          @click="openParcel"
        >
          <ChevronRight :size="20" :stroke-width="2" aria-hidden="true" />
          Открыть посылку
        </button>
        <button type="button" class="menu-row" @click="copyTracks">
          <Copy :size="20" :stroke-width="2" aria-hidden="true" />
          Скопировать трек-номера
        </button>
        <button
          v-if="context === 'detail'"
          type="button"
          class="menu-row"
          @click="editNote"
        >
          <Pencil :size="20" :stroke-width="2" aria-hidden="true" />
          Изменить заметку
        </button>
        <button
          v-if="context === 'detail'"
          type="button"
          class="menu-row"
          @click="openReassign"
        >
          <ArrowLeftRight :size="20" :stroke-width="2" aria-hidden="true" />
          Передать товары…
        </button>
        <button
          v-if="context === 'detail' && parcel?.status === 'requested'"
          type="button"
          class="menu-row"
          @click="cancelRequest"
        >
          <Undo2 :size="20" :stroke-width="2" aria-hidden="true" />
          Отменить запрос отправки
        </button>
        <button type="button" class="menu-row danger" @click="confirming = true">
          <Trash2 :size="20" :stroke-width="2" aria-hidden="true" />
          Удалить посылку
        </button>
      </div>
      <div class="sheet-actions">
        <button
          type="button"
          class="sheet-btn"
          :autofocus="context === 'list'"
          @click="emit('close')"
        >
          Закрыть
        </button>
      </div>
    </template>
  </AppSheet>
</template>
