<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { Plus } from "@lucide/vue";
import AppSheet from "./AppSheet.vue";
import {
  parcelById,
  removeParcelPhoto,
  setParcelPhoto,
  type PhotoKind,
} from "./store";

const props = withDefaults(defineProps<{ id: number; compact?: boolean }>(), { compact: false });

const parcel = computed(() => parcelById(props.id));
const sheetTitleId = useId();

const sheetOpen = ref(false);
const active = ref<{ kind: PhotoKind; index?: number } | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
let pending: { kind: PhotoKind; index?: number } | null = null;

const activeUrl = computed(() => {
  const current = active.value;
  const p = parcel.value;
  if (!current || !p) return "";
  if (current.kind === "order") return p.orderPhoto ?? "";
  if (current.kind === "waybill") return p.waybillPhoto ?? "";
  return p.inventoryPhotos?.[current.index ?? 0] ?? "";
});

const activeTitle = computed(() => {
  const current = active.value;
  if (!current) return "";
  if (current.kind === "order") return "Фото заказа";
  if (current.kind === "waybill") return "Накладная";
  return `Опись · лист ${(current.index ?? 0) + 1}`;
});

function pick(kind: PhotoKind, index?: number): void {
  pending = { kind, index };
  const input = fileInput.value;
  if (!input) return;
  input.value = "";
  input.click();
}

function openFilled(kind: PhotoKind, index?: number): void {
  active.value = { kind, index };
  sheetOpen.value = true;
}

function onFile(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !pending) return;
  const url = URL.createObjectURL(file);
  setParcelPhoto(props.id, pending.kind, url, pending.index);
  pending = null;
  input.value = "";
  sheetOpen.value = false;
  active.value = null;
}

function replaceActive(): void {
  const current = active.value;
  if (!current) return;
  const { kind, index } = current;
  sheetOpen.value = false;
  pick(kind, index);
}

function removeActive(): void {
  const current = active.value;
  if (!current) return;
  removeParcelPhoto(props.id, current.kind, current.index ?? 0);
  sheetOpen.value = false;
  active.value = null;
}
</script>

<template>
  <section v-if="props.compact" class="attach-compact" aria-labelledby="attach-label">
    <h2 id="attach-label" class="section-label">Документы</h2>
    <div class="attach-compact__strip">
      <button
        v-if="parcel?.orderPhoto"
        type="button"
        class="compact-tile"
        aria-label="Фото заказа — открыть действия"
        @click="openFilled('order')"
      >
        <span class="compact-thumb"><img :src="parcel.orderPhoto" alt="Фото заказа" /></span>
        <span>Фото заказа</span>
      </button>
      <button
        v-else
        type="button"
        class="compact-tile"
        aria-label="Добавить фото заказа"
        @click="pick('order')"
      >
        <span class="compact-thumb"><Plus :size="18" :stroke-width="2" aria-hidden="true" /></span>
        <span>Фото заказа</span>
      </button>

      <button
        v-if="parcel?.waybillPhoto"
        type="button"
        class="compact-tile"
        aria-label="Накладная — открыть действия"
        @click="openFilled('waybill')"
      >
        <span class="compact-thumb"><img :src="parcel.waybillPhoto" alt="Накладная" /></span>
        <span>Накладная</span>
      </button>
      <button
        v-else
        type="button"
        class="compact-tile"
        aria-label="Добавить фото накладной"
        @click="pick('waybill')"
      >
        <span class="compact-thumb"><Plus :size="18" :stroke-width="2" aria-hidden="true" /></span>
        <span>Накладная</span>
      </button>

      <button
        v-for="(photo, index) in parcel?.inventoryPhotos ?? []"
        :key="`${index}-${photo}`"
        type="button"
        class="compact-tile"
        :aria-label="`Опись, лист ${index + 1} — открыть действия`"
        @click="openFilled('inventory', index)"
      >
        <span class="compact-thumb">
          <img :src="photo" :alt="`Опись, лист ${index + 1}`" />
        </span>
        <span>Опись {{ index + 1 }}</span>
      </button>
      <button
        type="button"
        class="compact-tile"
        aria-label="Добавить лист описи"
        @click="pick('inventory')"
      >
        <span class="compact-thumb"><Plus :size="18" :stroke-width="2" aria-hidden="true" /></span>
        <span>{{ parcel?.inventoryPhotos?.length ? "Ещё лист" : "Опись" }}</span>
      </button>
    </div>

    <input
      ref="fileInput"
      type="file"
      accept="image/*"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      @change="onFile"
    />
  </section>

  <section v-else class="section attach-section" aria-labelledby="attach-label">
    <div class="section-head">
      <h2 id="attach-label" class="section-label">Документы</h2>
    </div>

    <div class="attach-grid">
      <div class="attach-group">
        <span class="attach-caption">Фото заказа</span>
        <button
          v-if="parcel?.orderPhoto"
          type="button"
          class="attach-tile"
          aria-label="Фото заказа — открыть действия"
          @click="openFilled('order')"
        >
          <img :src="parcel.orderPhoto" alt="Фото заказа" />
        </button>
        <button
          v-else
          type="button"
          class="attach-tile attach-tile--empty"
          aria-label="Добавить фото заказа"
          @click="pick('order')"
        >
          <Plus :size="20" :stroke-width="2" aria-hidden="true" />
          <span>Добавить</span>
        </button>
      </div>

      <div class="attach-group">
        <span class="attach-caption">Накладная</span>
        <button
          v-if="parcel?.waybillPhoto"
          type="button"
          class="attach-tile"
          aria-label="Накладная — открыть действия"
          @click="openFilled('waybill')"
        >
          <img :src="parcel.waybillPhoto" alt="Накладная" />
        </button>
        <button
          v-else
          type="button"
          class="attach-tile attach-tile--empty"
          aria-label="Добавить фото накладной"
          @click="pick('waybill')"
        >
          <Plus :size="20" :stroke-width="2" aria-hidden="true" />
          <span>Добавить</span>
        </button>
      </div>
    </div>

    <div class="attach-group attach-group--inventory">
      <span class="attach-caption">
        Опись
        <template v-if="parcel?.inventoryPhotos?.length">
          · {{ parcel.inventoryPhotos.length }}
        </template>
      </span>
      <div class="attach-strip">
        <button
          v-for="(photo, index) in parcel?.inventoryPhotos ?? []"
          :key="`${index}-${photo}`"
          type="button"
          class="attach-tile"
          :aria-label="`Опись, лист ${index + 1} — открыть действия`"
          @click="openFilled('inventory', index)"
        >
          <img :src="photo" :alt="`Опись, лист ${index + 1}`" />
        </button>
        <button
          type="button"
          class="attach-tile attach-tile--empty"
          aria-label="Добавить лист описи"
          @click="pick('inventory')"
        >
          <Plus :size="20" :stroke-width="2" aria-hidden="true" />
          <span>Добавить</span>
        </button>
      </div>
    </div>

    <input
      ref="fileInput"
      type="file"
      accept="image/*"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      @change="onFile"
    />
  </section>

  <AppSheet :open="sheetOpen" :labelledby="sheetTitleId" @close="sheetOpen = false">
    <h1 :id="sheetTitleId" class="sheet-title">{{ activeTitle }}</h1>
    <img v-if="activeUrl" :src="activeUrl" alt="" class="attach-preview" />
    <div class="sheet-actions">
      <button type="button" class="sheet-btn tonal" @click="replaceActive">Заменить</button>
      <button type="button" class="sheet-btn danger" @click="removeActive">Удалить</button>
      <button type="button" class="sheet-btn" @click="sheetOpen = false">Закрыть</button>
    </div>
  </AppSheet>
</template>

<style scoped>
.attach-compact {
  margin-top: var(--sp-4);
}
.attach-compact__strip {
  display: flex;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 2px;
}
.attach-compact__strip::-webkit-scrollbar {
  display: none;
}
.compact-tile {
  flex: none;
  width: 78px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
}
.compact-tile:active {
  opacity: 0.78;
}
.compact-thumb {
  width: 78px;
  height: 52px;
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text-3);
  overflow: hidden;
  display: grid;
  place-items: center;
}
.compact-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.attach-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-3);
}
.attach-group {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  min-width: 0;
}
.attach-group--inventory {
  margin-top: var(--sp-3);
}
.attach-caption {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}
.attach-tile {
  width: 100%;
  height: 104px;
  padding: 0;
  border: 0;
  border-radius: 14px;
  background: var(--surface-2);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-2);
}
.attach-tile:active {
  opacity: 0.8;
}
.attach-tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.attach-tile--empty {
  flex-direction: column;
  gap: var(--sp-1);
  font-size: 13px;
  font-weight: 600;
}
.attach-strip {
  display: flex;
  gap: var(--sp-2);
  overflow-x: auto;
  scrollbar-width: none;
}
.attach-strip::-webkit-scrollbar {
  display: none;
}
.attach-strip .attach-tile {
  flex: none;
  width: 104px;
}
.attach-preview {
  display: block;
  width: 100%;
  max-height: 240px;
  margin-top: var(--sp-4);
  border-radius: 14px;
  object-fit: contain;
  background: var(--surface-2);
}
</style>
