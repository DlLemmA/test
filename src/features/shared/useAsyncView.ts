// ============================================
// Async view state — one seam for "first load vs refetch vs error".
// A refetch keeps already rendered data mounted; only `refreshing` changes.
// ============================================

import { onScopeDispose, shallowRef, type ShallowRef } from "vue";

export type AsyncPhase = "loading" | "ready" | "error";

export type AsyncView<T> = {
  data: ShallowRef<T | null>;
  phase: ShallowRef<AsyncPhase>;
  refreshing: ShallowRef<boolean>;
  /** First load or retry after an error: show the skeleton. */
  reload(): void;
  /** Refetch of ready data: keep the subtree mounted, show the thin bar. */
  refresh(): Promise<void>;
};

/**
 * Owns the request lifecycle for one screen. Callers supply only the loader;
 * cancellation and the quiet-refetch counter stay private to this module.
 */
export function useAsyncView<T>(
  load: () => Promise<T | null>,
  onError?: (error: unknown) => void,
): AsyncView<T> {
  const data = shallowRef<T | null>(null);
  const phase = shallowRef<AsyncPhase>("loading");
  const refreshing = shallowRef(false);
  let quietLoads = 0;
  const scope = new AbortController();
  onScopeDispose(() => scope.abort());

  async function perform(showLoading: boolean): Promise<void> {
    if (showLoading) phase.value = "loading";
    else {
      quietLoads += 1;
      refreshing.value = true;
    }
    try {
      const result = await load();
      if (scope.signal.aborted) return;
      if (result === null) return;
      data.value = result;
      phase.value = "ready";
    } catch (error) {
      if (scope.signal.aborted) return;
      phase.value = "error";
      onError?.(error);
    } finally {
      if (!showLoading) quietLoads = Math.max(0, quietLoads - 1);
      if (quietLoads === 0) refreshing.value = false;
    }
  }

  return {
    data,
    phase,
    refreshing,
    reload: () => void perform(true),
    // If there is no ready subtree to protect, a refresh is a normal load.
    refresh: () => perform(phase.value !== "ready"),
  };
}
