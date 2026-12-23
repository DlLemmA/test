// ============================================
// Parcel comment — internal use-case of useParcelDetail. Owns the draft, the
// save lifecycle and its feedback: empty-string rule, write, toast and quiet
// refetch. Not public: callers cross the detail controller's seam.
// ============================================

import { computed, ref, watch, type ComputedRef, type Ref } from "vue";
import type { ToastType } from "@/core/state";
import { messageFromError } from "@/core/validation";
import type { ParcelUpdateInput } from "@/features/parcels/kernel/domain";

export type ParcelCommentOptions = {
  parcelId(): number | null;
  saved(): string;
  updateParcel(parcelId: number, input: ParcelUpdateInput): Promise<unknown>;
  notify(message: string, type: ToastType): void;
  refresh(): Promise<void>;
};

export type ParcelCommentUseCase = {
  value: ComputedRef<string>;
  dirty: ComputedRef<boolean>;
  saving: Ref<boolean>;
  error: Ref<string>;
  /** A keypress is a new draft; it also clears the previous save error. */
  setDraft(text: string): void;
  save(text: string): Promise<boolean>;
};

export function useParcelComment(options: ParcelCommentOptions): ParcelCommentUseCase {
  const savedComment = ref(options.saved());
  const draft = ref<string | null>(null);
  const saving = ref(false);
  const error = ref("");

  watch(options.saved, (next) => {
    savedComment.value = next;
    if (draft.value === savedComment.value) draft.value = null;
  });

  const value = computed(() => draft.value ?? savedComment.value);
  const dirty = computed(() => value.value.trim() !== savedComment.value.trim());

  function setDraft(text: string): void {
    draft.value = text;
    error.value = "";
  }

  async function save(text: string): Promise<boolean> {
    if (saving.value) return false;
    const parcelId = options.parcelId();
    if (parcelId === null) return false;

    setDraft(text);
    const next = text.trim();
    if (next === savedComment.value) {
      draft.value = null;
      error.value = "";
      return true;
    }

    saving.value = true;
    error.value = "";
    try {
      await options.updateParcel(parcelId, { comment: next || null });
      savedComment.value = next;
      draft.value = next;
      options.notify("Заметка сохранена", "success");
      // The inline note stays mounted; the refetch is quiet behind it.
      await options.refresh();
      return true;
    } catch (cause) {
      // Keep the draft so the next blur retries the same text.
      error.value = messageFromError(cause, "Не удалось сохранить заметку. Попробуйте ещё раз.");
      console.error(cause);
      return false;
    } finally {
      saving.value = false;
    }
  }

  return { value, dirty, saving, error, setDraft, save };
}
