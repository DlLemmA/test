<script setup lang="ts">
import { ref, watch } from "vue";
import AppDrawer from "@/features/shared/ui/AppDrawer.vue";
import { parcelItemRepository, parcelRepository } from "@/features/parcels/kernel/infrastructure";
import type { Parcel } from "@/features/parcels/kernel/domain";
import { formatDateNumeric } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { pickerCaretHtml } from "@/features/shared/ui/pickerCaret";
import type { FormSaveResult } from "../useParcelDetail";

const props = defineProps<{
  open: boolean;
  itemId: number | null;
  save(itemId: number, targetParcelId: number): Promise<FormSaveResult>;
  noTargets(): void;
}>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const drafts = ref<Parcel[]>([]);
const targetId = ref(0);

watch(
  () => [props.open, props.itemId] as const,
  async ([open, itemId]) => {
    if (!open || itemId == null) return;
    const [item, parcels] = await Promise.all([
      parcelItemRepository.findById(itemId),
      parcelRepository.findAll(),
    ]);
    drafts.value = parcels.filter(
      (parcel) => parcel.id !== item?.parcelId && parcel.status === "draft",
    );
    targetId.value = drafts.value[0]?.id ?? 0;
    if (drafts.value.length === 0) props.noTargets();
  },
  { immediate: true },
);

async function submit(): Promise<void> {
  const itemId = props.itemId;
  if (!itemId || !targetId.value) return;
  await props.save(itemId, targetId.value);
}
</script>

<template>
  <AppDrawer :open="open" title="Переместить товар" @update:open="emit('update:open', $event)">
    <form id="moveForm" @submit.prevent="submit">
      <div class="field">
        <label>Выберите посылку</label>
        <div class="picker">
          <select v-model.number="targetId" class="picker__control" name="targetParcel">
            <option v-for="draft in drafts" :key="draft.id" :value="draft.id">
              Посылка №{{ draft.id }} ({{ formatDateNumeric(draft.createdAt) }})
            </option>
          </select>
          <span v-html="pickerCaretHtml" />
        </div>
      </div>
      <div class="actions"><button type="submit">Переместить</button></div>
    </form>
  </AppDrawer>
</template>
