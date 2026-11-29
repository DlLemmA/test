<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import AppDropdownMenu from "@/features/shared/ui/AppDropdownMenu.vue";
import AppDropdownMenuItem from "@/features/shared/ui/AppDropdownMenuItem.vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import { markParcelTransition } from "@/app/viewTransitions";
import { parcelReadModel } from "@/features/parcels/kernel/presentation/ParcelReadModel";
import type { Parcel } from "@/features/parcels/kernel/domain";

const props = defineProps<{ parcel: Parcel }>();

const emit = defineEmits<{
  export: [id: number];
  delete: [id: number];
}>();

const facts = computed(() => parcelReadModel(props.parcel));

function onOpen(event: MouseEvent): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  markParcelTransition(props.parcel.id);
}
</script>

<template>
  <div class="item parcel-entry" :data-status="props.parcel.status">
    <div class="parcel-entry__date" :title="facts.date.title">
      <b>{{ facts.date.day }}</b>
      <span>{{ facts.date.month }}</span>
    </div>
    <div class="parcel-entry__body min-w-0">
      <div class="parcel-entry__head">
        <b>{{ facts.title }}</b>
      </div>
      <div class="parcel-entry__hint">{{ facts.nextStep }}</div>
    </div>
    <div class="parcel-entry__actions">
      <RouterLink
        class="btn-icon btn-primary"
        :data-open="props.parcel.id"
        :aria-label="`Открыть посылку ${facts.title}`"
        :to="{ name: 'parcel', params: { parcelId: String(props.parcel.id) } }"
        @click.capture="onOpen"
      >
        <AppIcon name="arrowRight" />
      </RouterLink>
      <AppDropdownMenu
        :label="`Действия с посылкой ${facts.title}`"
        :title="`Действия с посылкой ${facts.title}`"
      >
        <AppDropdownMenuItem
          :data-export="props.parcel.id"
          :aria-label="`Экспорт в Excel: ${facts.title}`"
          @select="emit('export', props.parcel.id)"
        >
          <AppIcon name="sheet" /> Экспорт в Excel
        </AppDropdownMenuItem>
        <AppDropdownMenuItem
          class="is-danger"
          :data-del="props.parcel.id"
          :aria-label="`Удалить посылку ${facts.title}`"
          @select="emit('delete', props.parcel.id)"
        >
          <AppIcon name="trash" /> Удалить
        </AppDropdownMenuItem>
      </AppDropdownMenu>
    </div>
  </div>
</template>
