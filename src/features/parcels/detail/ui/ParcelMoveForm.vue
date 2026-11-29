<script setup lang="ts">
import { ref, watch } from "vue";
import AppDrawer from "@/features/shared/ui/AppDrawer.vue";
import type { Parcel } from "@/features/parcels/kernel/domain";
import { formatDateNumeric } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import { pickerCaretHtml } from "@/features/shared/ui/pickerCaret";
import type { FormSaveResult } from "../useParcelDetail";

const props = defineProps<{
  open: boolean;
  itemId: number | null;
  /** Ready targets come from the detail controller, never from a repository. */
  targets: readonly Parcel[];
  save(itemId: number, targetParcelId: number): Promise<FormSaveResult>;
}>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const targetId = ref(0);

watch(
  () => props.targets,
  (targets) => {
    targetId.value = targets[0]?.id ?? 0;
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
            <option v-for="draft in targets" :key="draft.id" :value="draft.id">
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
