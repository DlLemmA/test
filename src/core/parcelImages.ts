// ============================================
// Parcel order images in a private Supabase Storage bucket.
// Path is stored on the parcel row; reads use signed URLs (private bucket).
// ============================================

import { getSupabaseClient } from "./supabase";
import { isTestMode } from "./testMode";

export const PARCEL_IMAGES_BUCKET = "parcel-images";
const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour; refreshed on load
export const PARCEL_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

// The dev/e2e session has no real Supabase token, so Storage writes would be
// rejected by RLS as `anon`. Keep test images local to the browser instead.
const TEST_IMAGES_KEY = "pindo-e2e-parcel-images";
const testImageUrls = new Map<string, string>();

function loadTestImageUrls(): void {
  if (testImageUrls.size > 0 || typeof sessionStorage === "undefined") return;
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(TEST_IMAGES_KEY) ?? "{}");
    if (parsed && typeof parsed === "object") {
      for (const [path, url] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof url === "string") testImageUrls.set(path, url);
      }
    }
  } catch {
    // A corrupted or full sessionStorage just means no image preview after reload.
  }
}

function persistTestImageUrls(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(TEST_IMAGES_KEY, JSON.stringify(Object.fromEntries(testImageUrls)));
  } catch {
    // Quota errors are fine: the in-memory map still serves this session.
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)), { once: true });
    reader.addEventListener("error", () => reject(new Error("Не удалось прочитать файл")), {
      once: true,
    });
    reader.readAsDataURL(file);
  });
}

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export function isAllowedParcelImage(file: File): boolean {
  return ALLOWED_TYPES.has(file.type);
}

function extFor(file: File): string {
  const name = file.name.toLowerCase();
  const match = name.match(/\.([a-z0-9]+)$/);
  if (match?.[1]) return match[1];
  const byType: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/heif": "heif",
  };
  return byType[file.type] ?? "jpg";
}

export function parcelImagePath(parcelId: number, file: File): string {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : String(Date.now());
  return `parcel-${parcelId}/${id}.${extFor(file)}`;
}

export async function uploadParcelImage(parcelId: number, file: File): Promise<string> {
  if (!isAllowedParcelImage(file)) {
    throw new Error("Поддерживаются только изображения JPEG, PNG, WebP или HEIC");
  }
  if (file.size > PARCEL_IMAGE_MAX_BYTES) {
    throw new Error("Файл слишком большой (максимум 10 МБ)");
  }
  const path = parcelImagePath(parcelId, file);
  if (isTestMode()) {
    loadTestImageUrls();
    testImageUrls.set(path, await fileToDataUrl(file));
    persistTestImageUrls();
    return path;
  }
  const supabase = getSupabaseClient();
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    throw new Error("Нет доступа к загрузке фото — войдите заново");
  }
  const { error } = await supabase.storage.from(PARCEL_IMAGES_BUCKET).upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  });
  if (error) {
    if (error.name === "AccessDenied" || error.message.includes("row-level security")) {
      throw new Error("Нет доступа к загрузке фото — войдите заново");
    }
    throw new Error(error.message || "Не удалось загрузить картинку");
  }
  return path;
}

export async function removeParcelImage(path: string): Promise<void> {
  if (!path) return;
  if (isTestMode()) {
    loadTestImageUrls();
    testImageUrls.delete(path);
    persistTestImageUrls();
    return;
  }
  const { error } = await getSupabaseClient().storage.from(PARCEL_IMAGES_BUCKET).remove([path]);
  if (error) throw new Error(error.message || "Не удалось удалить картинку");
}

export async function signedParcelImageUrl(path: string): Promise<string | null> {
  if (!path) return null;
  if (isTestMode()) {
    loadTestImageUrls();
    return testImageUrls.get(path) ?? null;
  }
  const supabase = getSupabaseClient();
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    throw new Error("Нет доступа к картинке — войдите заново");
  }
  const { data, error } = await supabase.storage
    .from(PARCEL_IMAGES_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error) throw new Error(error.message || "Не удалось открыть картинку");
  return data.signedUrl;
}
