// ============================================
// Tracks page controller — owns loading, row errors and optimistic writes.
// The view owns the DOM; it sends the full tag list after every edit.
// ============================================

import { computed, reactive, shallowRef, type ComputedRef, type Ref, type ShallowRef } from "vue";
import type { ToastType } from "@/core/state";
import type { Customer } from "@/features/customers/kernel/domain";
import type { Parcel, ParcelItem, ParcelItemUpdateInput } from "@/features/parcels/kernel/domain";
import { findTrackSection } from "./model/TracksQueue";

export type ParcelTracksData = {
  parcel: Parcel;
  items: ParcelItem[];
  customers: Customer[];
};

export type ParcelTracksDeps = {
  load(parcelId: number): Promise<ParcelTracksData | null>;
  updateItem(itemId: number, input: ParcelItemUpdateInput): Promise<ParcelItem>;
  notify(message: string, type: ToastType): void;
};

export type TrackSaveResult = { ok: true } | { ok: false; reason: "duplicate" | "failed" };

export type ParcelTracksScreen = {
  parcel: Parcel | null;
  queue: ReturnType<typeof findTrackSection>;
  saving: boolean;
};

export type ParcelTracksController = {
  phase: ShallowRef<"loading" | "ready" | "error">;
  refreshing: ShallowRef<boolean>;
  query: Ref<string>;
  unconfirmedOnly: Ref<boolean>;
  customerFilter: Ref<number | null>;
  customerOptions: ComputedRef<Customer[]>;
  screen: ComputedRef<ParcelTracksScreen>;
  errors: Record<number, string>;
  refresh(): Promise<void>;
  clearError(itemId: number): void;
  markDuplicate(itemId: number): void;
  setTracks(itemId: number, next: readonly string[]): Promise<TrackSaveResult>;
  toggleComplete(itemId: number): Promise<void>;
};

const DUPLICATE_ERROR = "Этот трек-номер уже есть у этого товара";
const SAVE_ERROR = "Не удалось сохранить трек-номер. Проверьте соединение и попробуйте ещё раз.";

function normalizeTracks(next: readonly string[]): string[] {
  return next.map((code) => code.trim()).filter(Boolean);
}

function sameTracks(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((code, index) => code === right[index]);
}

function hasDuplicate(tracks: readonly string[]): boolean {
  const seen = new Set<string>();
  for (const code of tracks) {
    const key = code.toLocaleLowerCase("ru-RU");
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

export function useParcelTracks(parcelId: number, deps: ParcelTracksDeps): ParcelTracksController {
  const phase = shallowRef<"loading" | "ready" | "error">("loading");
  const refreshing = shallowRef(false);
  const query = shallowRef("");
  const unconfirmedOnly = shallowRef(true);
  const customerFilter = shallowRef<number | null>(null);
  const parcel = shallowRef<Parcel | null>(null);
  const items = shallowRef<ParcelItem[]>([]);
  const customers = shallowRef<Customer[]>([]);
  const errors = reactive<Record<number, string>>({});
  const saving = shallowRef(false);

  const queue = computed(() =>
    findTrackSection(
      items.value,
      customers.value,
      query.value,
      unconfirmedOnly.value,
      customerFilter.value,
    ),
  );
  const customerOptions = computed(() => {
    const present = new Set(items.value.map((item) => item.customerId));
    return customers.value.filter((customer) => present.has(customer.id));
  });
  const screen = computed<ParcelTracksScreen>(() => ({
    parcel: parcel.value,
    queue: queue.value,
    saving: saving.value,
  }));

  async function refresh(): Promise<void> {
    const first = phase.value !== "ready";
    if (first) phase.value = "loading";
    else refreshing.value = true;
    try {
      const loaded = await deps.load(parcelId);
      if (!loaded) {
        parcel.value = null;
        items.value = [];
        customers.value = [];
        phase.value = "error";
      } else {
        parcel.value = loaded.parcel;
        items.value = [...loaded.items];
        customers.value = [...loaded.customers];
        for (const id of Object.keys(errors)) delete errors[Number(id)];
        phase.value = "ready";
      }
    } catch (error) {
      console.error(error);
      phase.value = "error";
    } finally {
      refreshing.value = false;
    }
  }

  function replace(updated: ParcelItem): void {
    items.value = items.value.map((entry) => (entry.id === updated.id ? updated : entry));
  }

  function clearError(itemId: number): void {
    if (errors[itemId]) delete errors[itemId];
  }

  function markDuplicate(itemId: number): void {
    errors[itemId] = DUPLICATE_ERROR;
  }

  async function setTracks(itemId: number, next: readonly string[]): Promise<TrackSaveResult> {
    const entry = items.value.find((candidate) => candidate.id === itemId);
    if (!entry) return { ok: false, reason: "failed" };
    const tracks = normalizeTracks(next);

    if (hasDuplicate(tracks)) {
      markDuplicate(itemId);
      return { ok: false, reason: "duplicate" };
    }
    clearError(itemId);
    if (sameTracks(entry.trackNumbers, tracks)) return { ok: true };

    // Show the new tag immediately; a failed write restores the saved item.
    replace(entry.update({ trackNumbers: tracks }));
    saving.value = true;
    try {
      const updated = await deps.updateItem(itemId, { trackNumbers: tracks });
      replace(updated);
      return { ok: true };
    } catch (error) {
      console.error(error);
      replace(entry);
      errors[itemId] = SAVE_ERROR;
      return { ok: false, reason: "failed" };
    } finally {
      saving.value = false;
    }
  }

  async function toggleComplete(itemId: number): Promise<void> {
    const entry = items.value.find((candidate) => candidate.id === itemId);
    if (!entry) return;
    const complete = !entry.tracksCompleted;
    clearError(itemId);
    saving.value = true;
    try {
      replace(
        await deps.updateItem(itemId, {
          tracksCompletedAt: complete ? new Date().toISOString() : undefined,
        }),
      );
      deps.notify(
        complete ? `${entry.name} · треки заполнены` : `${entry.name} · отметка с треков снята`,
        complete ? "success" : "info",
      );
    } catch (error) {
      console.error(error);
      errors[itemId] = "Не удалось изменить отметку о треках. Попробуйте ещё раз.";
    } finally {
      saving.value = false;
    }
  }

  return {
    phase,
    refreshing,
    query,
    unconfirmedOnly,
    customerFilter,
    customerOptions,
    screen,
    errors,
    refresh,
    clearError,
    markDuplicate,
    setTracks,
    toggleComplete,
  };
}
