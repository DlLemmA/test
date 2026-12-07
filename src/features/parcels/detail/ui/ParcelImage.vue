<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import AppIcon from "@/features/shared/ui/AppIcon.vue";
import { removeParcelImage, signedParcelImageUrl, uploadParcelImage } from "@/core/parcelImages";

const props = defineProps<{
  parcelId: number;
  imagePath: string | undefined;
  saveImagePath(path: string | null): Promise<{ ok: true } | { ok: false; message: string }>;
}>();

const fileInput = ref<HTMLInputElement | null>(null);
const imageUrl = ref<string | null>(null);
const loading = ref(false);
const busy = ref(false);
const error = ref("");

let loadToken = 0;

async function loadUrl(path: string | undefined): Promise<void> {
  const token = ++loadToken;
  imageUrl.value = null;
  if (!path) return;
  loading.value = true;
  try {
    const url = await signedParcelImageUrl(path);
    if (token === loadToken) imageUrl.value = url;
  } catch (e) {
    if (token === loadToken)
      error.value = e instanceof Error ? e.message : "Не удалось открыть картинку";
  } finally {
    if (token === loadToken) loading.value = false;
  }
}

watch(
  () => props.imagePath,
  (path) => {
    error.value = "";
    void loadUrl(path);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  loadToken++;
});

function pick(): void {
  error.value = "";
  fileInput.value?.click();
}

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || busy.value) return;
  busy.value = true;
  error.value = "";
  const previous = props.imagePath;
  try {
    const path = await uploadParcelImage(props.parcelId, file);
    const result = await props.saveImagePath(path);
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
    busy.value = false;
  }
}

async function removeImage(): Promise<void> {
  if (!props.imagePath || busy.value) return;
  busy.value = true;
  error.value = "";
  const previous = props.imagePath;
  try {
    const result = await props.saveImagePath(null);
    if (!result.ok) {
      error.value = result.message;
      return;
    }
    await removeParcelImage(previous).catch(() => undefined);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось удалить картинку";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="parcel-image" aria-label="Фото заказа">
    <div class="parcel-image__head">
      <span class="parcel-image__title">Фото заказа</span>
      <div class="parcel-image__actions">
        <button type="button" class="text-btn" :disabled="busy" @click="pick">
          <AppIcon name="plus" /> {{ imagePath ? "Заменить" : "Добавить" }}
        </button>
        <button
          v-if="imagePath"
          type="button"
          class="text-btn parcel-image__remove"
          :disabled="busy"
          @click="removeImage"
        >
          Удалить
        </button>
      </div>
    </div>

    <input
      ref="fileInput"
      class="sr-only"
      type="file"
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
      tabindex="-1"
      aria-label="Выбрать фото заказа"
      @change="onFileChange"
    />

    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-else-if="busy" class="small muted">
      {{ imagePath ? "Обновляем фото…" : "Загружаем фото…" }}
    </p>
    <p v-else-if="loading" class="small muted">Загружаем фото…</p>

    <a
      v-if="imageUrl"
      class="parcel-image__preview"
      :href="imageUrl"
      target="_blank"
      rel="noopener noreferrer"
    >
      <img :src="imageUrl" alt="Фото заказа" class="parcel-image__img" loading="lazy" />
      <span class="parcel-image__hint">Открыть целиком</span>
    </a>
    <p v-else-if="!loading && !busy" class="small muted parcel-image__empty">
      Скрин заказа или фото — чтобы быстрее узнавать посылку.
    </p>
  </section>
</template>

<style scoped>
.parcel-image {
  padding: var(--space-2-5) 0;
  border-bottom: 1px solid var(--color-line);
}
.parcel-image__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
}
.parcel-image__title {
  color: var(--color-muted);
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}
.parcel-image__actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.parcel-image__remove {
  color: var(--color-negative);
}
.parcel-image__preview {
  display: block;
  margin-top: var(--space-2);
  text-decoration: none;
}
.parcel-image__img {
  display: block;
  width: 100%;
  max-width: 320px;
  max-height: 240px;
  object-fit: cover;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
  background: var(--color-slate-50);
}
.parcel-image__hint {
  display: inline-block;
  margin-top: var(--space-1);
  color: var(--color-muted);
  font-size: 12px;
}
.parcel-image__empty {
  margin: var(--space-1-5) 0 0;
}
</style>
