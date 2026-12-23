<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import AppDrawer from "@/features/shared/ui/AppDrawer.vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import { removeParcelImage, signedParcelImageUrl, uploadParcelImage } from "@/core/parcelImages";
import type { ParcelImageKind } from "../useParcelDetail";

const props = defineProps<{
  parcelId: number;
  orderImagePath: string | undefined;
  waybillImagePath: string | undefined;
  saveImagePath(
    kind: ParcelImageKind,
    path: string | null,
  ): Promise<{ ok: true } | { ok: false; message: string }>;
}>();

const urls = reactive<Record<ParcelImageKind, string | null>>({
  order: null,
  waybill: null,
});
const loading = reactive<Record<ParcelImageKind, boolean>>({
  order: false,
  waybill: false,
});
const tokens: Record<ParcelImageKind, number> = { order: 0, waybill: 0 };
const busy = ref<ParcelImageKind | null>(null);
const error = ref("");

const sheetOpen = ref(false);
const activeKind = ref<ParcelImageKind | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
let pendingKind: ParcelImageKind | null = null;

const activeUrl = computed(() => {
  const kind = activeKind.value;
  return kind ? urls[kind] : null;
});
const activeTitle = computed(() => (activeKind.value === "waybill" ? "Накладная" : "Фото заказа"));

function pathFor(kind: ParcelImageKind): string | undefined {
  return kind === "waybill" ? props.waybillImagePath : props.orderImagePath;
}

async function loadUrl(kind: ParcelImageKind, path: string | undefined): Promise<void> {
  const token = ++tokens[kind];
  urls[kind] = null;
  if (!path) {
    loading[kind] = false;
    return;
  }
  loading[kind] = true;
  try {
    const url = await signedParcelImageUrl(path);
    if (token === tokens[kind]) urls[kind] = url;
  } catch (e) {
    if (token === tokens[kind])
      error.value = e instanceof Error ? e.message : "Не удалось открыть картинку";
  } finally {
    if (token === tokens[kind]) loading[kind] = false;
  }
}

watch(
  () => props.orderImagePath,
  (path) => {
    error.value = "";
    void loadUrl("order", path);
  },
  { immediate: true },
);
watch(
  () => props.waybillImagePath,
  (path) => {
    error.value = "";
    void loadUrl("waybill", path);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  tokens.order++;
  tokens.waybill++;
});

function pick(kind: ParcelImageKind): void {
  error.value = "";
  pendingKind = kind;
  const input = fileInput.value;
  if (!input) return;
  input.value = "";
  input.click();
}

function openFilled(kind: ParcelImageKind): void {
  activeKind.value = kind;
  sheetOpen.value = true;
}

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  const kind = pendingKind;
  pendingKind = null;
  input.value = "";
  if (!file || !kind || busy.value) return;
  busy.value = kind;
  error.value = "";
  const previous = pathFor(kind);
  try {
    const path = await uploadParcelImage(props.parcelId, file);
    const result = await props.saveImagePath(kind, path);
    if (!result.ok) {
      // Keep the uploaded object: a failed refetch can still mean the DB write
      // succeeded, and deleting it would break the saved path.
      error.value = result.message;
      return;
    }
    if (previous) await removeParcelImage(previous).catch(() => undefined);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось загрузить картинку";
  } finally {
    busy.value = null;
  }
}

function replaceActive(): void {
  const kind = activeKind.value;
  if (!kind) return;
  sheetOpen.value = false;
  pick(kind);
}

async function removeActive(): Promise<void> {
  const kind = activeKind.value;
  if (!kind || busy.value) return;
  const previous = pathFor(kind);
  if (!previous) return;
  busy.value = kind;
  error.value = "";
  try {
    const result = await props.saveImagePath(kind, null);
    if (!result.ok) {
      error.value = result.message;
      return;
    }
    await removeParcelImage(previous).catch(() => undefined);
    sheetOpen.value = false;
    activeKind.value = null;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось удалить картинку";
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <section class="parcel-attachments" aria-labelledby="parcelDocumentsTitle">
    <h2 id="parcelDocumentsTitle" class="parcel-attachments__title">Документы</h2>
    <div class="parcel-attachments__strip">
      <button
        v-if="urls.order"
        type="button"
        class="compact-tile"
        :class="{ 'is-busy': busy === 'order' }"
        :disabled="busy !== null"
        :aria-busy="busy === 'order'"
        aria-label="Фото заказа — открыть действия"
        @click="openFilled('order')"
      >
        <span class="compact-thumb">
          <img :src="urls.order" alt="Фото заказа" />
        </span>
        <span>Фото заказа</span>
      </button>
      <button
        v-else
        type="button"
        class="compact-tile"
        :class="{ 'is-busy': busy === 'order' }"
        :disabled="busy !== null || loading.order"
        :aria-busy="busy === 'order'"
        aria-label="Добавить фото заказа"
        @click="pick('order')"
      >
        <span class="compact-thumb">
          <AppIcon name="plus" />
        </span>
        <span>Фото заказа</span>
      </button>

      <button
        v-if="urls.waybill"
        type="button"
        class="compact-tile"
        :class="{ 'is-busy': busy === 'waybill' }"
        :disabled="busy !== null"
        :aria-busy="busy === 'waybill'"
        aria-label="Накладная — открыть действия"
        @click="openFilled('waybill')"
      >
        <span class="compact-thumb">
          <img :src="urls.waybill" alt="Накладная" />
        </span>
        <span>Накладная</span>
      </button>
      <button
        v-else
        type="button"
        class="compact-tile"
        :class="{ 'is-busy': busy === 'waybill' }"
        :disabled="busy !== null || loading.waybill"
        :aria-busy="busy === 'waybill'"
        aria-label="Добавить фото накладной"
        @click="pick('waybill')"
      >
        <span class="compact-thumb">
          <AppIcon name="plus" />
        </span>
        <span>Накладная</span>
      </button>
    </div>

    <p v-if="error" class="field-error parcel-attachments__error" role="alert">{{ error }}</p>

    <input
      ref="fileInput"
      class="sr-only"
      type="file"
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
      tabindex="-1"
      aria-hidden="true"
      @change="onFileChange"
    />

    <AppDrawer :open="sheetOpen" :title="activeTitle" @update:open="sheetOpen = $event">
      <img v-if="activeUrl" :src="activeUrl" alt="" class="parcel-attachment-preview" />
      <template #footer>
        <div class="parcel-attachment-actions">
          <button
            type="button"
            class="btn-secondary"
            :disabled="busy !== null"
            @click="replaceActive"
          >
            Заменить
          </button>
          <button type="button" class="btn-danger" :disabled="busy !== null" @click="removeActive">
            Удалить
          </button>
        </div>
      </template>
    </AppDrawer>
  </section>
</template>

<style scoped>
.parcel-attachments {
  padding: var(--space-2-5) 0;
  border-bottom: 1px solid var(--color-line);
}
.parcel-attachments__title {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--text-xs);
  font-weight: 650;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}
.parcel-attachments__strip {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-2);
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 2px;
}
.parcel-attachments__strip::-webkit-scrollbar {
  display: none;
}
.compact-tile {
  flex: none;
  width: 78px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-ink-soft);
  font-size: var(--text-xs);
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
}
.compact-tile:active {
  background: transparent;
  opacity: 0.78;
}
.compact-tile.is-busy {
  opacity: 0.55;
}
.compact-thumb {
  width: 78px;
  height: 52px;
  border-radius: var(--radius-lg);
  background: color-mix(in oklab, var(--color-line) 55%, var(--color-paper));
  color: var(--color-muted);
  overflow: hidden;
  display: grid;
  place-items: center;
}
.compact-thumb .icon {
  width: 18px;
  height: 18px;
}
.compact-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.parcel-attachments__error {
  margin: var(--space-1-5) 0 0;
}
.parcel-attachment-preview {
  display: block;
  width: 100%;
  max-height: 50dvh;
  object-fit: contain;
  border-radius: var(--radius-lg);
  background: var(--color-canvas);
}
.parcel-attachment-actions {
  display: flex;
  gap: var(--space-2);
}
.parcel-attachment-actions button {
  flex: 1;
  min-block-size: 44px;
}
</style>
