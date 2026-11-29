// ============================================
// Receiving flow — the deep module. It owns the reducer, every write, camera
// lifecycle and feedback. The Vue shell renders refs and calls named methods.
// ============================================

import { computed, ref, shallowRef, type ComputedRef, type Ref, type ShallowRef } from "vue";
import type { ToastType } from "@/core/state";
import type { Customer } from "@/features/customers/kernel/domain";
import { Parcel, type ParcelItem } from "@/features/parcels/kernel/domain";
import {
  initialReceivingState,
  itemsToFinish,
  receivingFacts,
  receivingReducer,
  weightsForItem,
  type ReceivingEvent,
  type ReceivingFacts,
  type ReceivingState,
} from "./model/Receiving";
import type { Scanner } from "./adapters/scanner";

export interface ReceivingStore {
  load(parcelId: number): Promise<{ parcel: Parcel; items: ParcelItem[]; customers: Customer[] }>;
  saveWeights(itemId: number, weightsG: number[]): Promise<ParcelItem>;
  markLost(itemId: number): Promise<ParcelItem>;
  restoreItem(itemId: number): Promise<ParcelItem>;
  finishItem(itemId: number): Promise<ParcelItem>;
}

export type ReceivingFlowError = { message: string; label: string };

export type ReceivingFlowDeps = {
  store: ReceivingStore;
  scanner: Scanner;
  notify(message: string, type: ToastType): void;
  video(): HTMLVideoElement | null;
  onScan(found: boolean, code: string): void;
  onFocus(target: "weight" | "error"): void;
  onComplete(): void;
};

export type UseReceivingFlow = {
  state: ShallowRef<ReceivingState>;
  facts: ComputedRef<ReceivingFacts>;
  cameraOn: Ref<boolean>;
  cameraWanted: Ref<boolean>;
  error: ShallowRef<ReceivingFlowError | null>;
  hint: Ref<string>;
  ready: Promise<void>;
  startScanning(): void;
  startManual(): void;
  back(): void;
  backToScan(): void;
  scan(code: string): void;
  choose(key: string): void;
  ticket(key: string): void;
  nextSibling(): void;
  skip(): void;
  weight(key: string, grams: number): Promise<void>;
  setLost(itemId: number, lost: boolean): Promise<void>;
  manualWeights(values: readonly { key: string; grams: number }[]): Promise<void>;
  finish(): void;
  confirm(): Promise<void>;
  toggleCamera(): void;
  close(): void;
  retry(): void;
};

export function useReceivingFlow(parcelId: number, deps: ReceivingFlowDeps): UseReceivingFlow {
  // The reducer replaces the whole state, so a shallow ref keeps it reactive
  // without making every nested map deep-reactive.
  const loadingParcel = Parcel.fromPersistence({
    id: parcelId,
    status: "received",
    createdAt: new Date().toISOString(),
    boxWeightG: 0,
    shippingCostBYN: 0,
  });
  const state = shallowRef<ReceivingState>(initialReceivingState(loadingParcel, [], []));
  const facts = computed(() => receivingFacts(state.value));
  const cameraOn = ref(false);
  const cameraWanted = ref(true);
  const error = shallowRef<ReceivingFlowError | null>(null);
  const hint = ref("Сканируйте трек-номер");
  let closed = false;
  let retry: (() => void) | null = null;
  let lastTicketKey: string | null = null;

  const ready = deps.store.load(parcelId).then(({ parcel, items, customers }) => {
    state.value = initialReceivingState(parcel, items, customers);
  });

  function showError(message: string, label: string, action: () => void): void {
    error.value = { message, label };
    retry = action;
    deps.onFocus("error");
  }

  function hideError(): void {
    error.value = null;
    retry = null;
  }

  function syncCamera(): void {
    const shouldRun =
      !closed &&
      state.value.step === "scanning" &&
      state.value.mode === "camera" &&
      cameraWanted.value;
    if (shouldRun && !cameraOn.value) {
      cameraOn.value = true;
      hint.value = "Наведите камеру на штрихкод";
      const video = deps.video();
      if (video) {
        void deps.scanner
          .start(video, (code) => {
            if (cameraOn.value) scan(code);
          })
          .then(() => hideError())
          .catch(() => {
            cameraOn.value = false;
            cameraWanted.value = false;
            hint.value = "Камера недоступна — введите трек вручную";
            showError("Камера недоступна — введите трек вручную", "Списком", () => {
              hideError();
              startManual();
            });
          });
      }
    } else if (!shouldRun && cameraOn.value) {
      deps.scanner.stop();
      cameraOn.value = false;
    }
  }

  function dispatch(event: ReceivingEvent): void {
    const next = receivingReducer(state.value, event);
    if (next === state.value) return;
    state.value = next;
    if (state.value.step === "scanning") hint.value = "Сканируйте трек-номер";
    if (state.value.step === "ticket" && state.value.activeKey !== lastTicketKey) {
      lastTicketKey = state.value.activeKey;
      deps.onFocus("weight");
    }
    syncCamera();
  }

  function itemName(itemId: number): string {
    return state.value.items.find((item) => item.id === itemId)?.name ?? "Товар";
  }

  async function persistWeights(itemId: number): Promise<boolean> {
    try {
      const saved = await deps.store.saveWeights(itemId, weightsForItem(state.value, itemId));
      dispatch({ type: "itemSaved", item: saved });
      hideError();
      return true;
    } catch (err) {
      console.error(err);
      showError(
        "Не удалось сохранить вес. Проверьте соединение и попробуйте ещё раз.",
        "Повторить",
        () => {
          void persistWeights(itemId);
        },
      );
      return false;
    }
  }

  async function weight(key: string, grams: number): Promise<void> {
    const unit = state.value.byKey.get(key);
    if (!unit) return;
    dispatch({ type: "weight", key, grams });
    if (!(await persistWeights(unit.itemId))) return;
    deps.notify(
      `${itemName(unit.itemId)} · трек ${unit.idx + 1} · ${grams} г сохранено`,
      "success",
    );
  }

  async function setLost(itemId: number, lost: boolean): Promise<void> {
    const item = state.value.items.find((entry) => entry.id === itemId);
    if (!item) return;
    try {
      const saved = lost ? await deps.store.markLost(itemId) : await deps.store.restoreItem(itemId);
      dispatch({ type: lost ? "lost" : "restore", itemId });
      dispatch({ type: "itemSaved", item: saved });
      hideError();
      deps.notify(`${item.name} — ${lost ? "потерян" : "не потерян"}`, lost ? "warn" : "info");
    } catch (err) {
      console.error(err);
      showError(
        lost
          ? "Не удалось отметить потерю. Попробуйте ещё раз."
          : "Не удалось вернуть товар. Попробуйте ещё раз.",
        "Повторить",
        () => {
          void setLost(itemId, lost);
        },
      );
    }
  }

  async function manualWeights(values: readonly { key: string; grams: number }[]): Promise<void> {
    dispatch({ type: "manualWeights", values });
    const changedItems = new Set(
      values.flatMap(({ key }) => {
        const unit = state.value.byKey.get(key);
        return unit ? [unit.itemId] : [];
      }),
    );
    // Each save dispatches `itemSaved`; keep those reducer updates ordered.
    let allSaved = true;
    for (const itemId of changedItems) {
      // oxlint-disable-next-line no-await-in-loop
      allSaved = (await persistWeights(itemId)) && allSaved;
    }
    if (allSaved) deps.notify("Веса сохранены", "success");
  }

  async function confirm(): Promise<void> {
    if (state.value.saving) return;
    dispatch({ type: "commitStart" });
    try {
      // Finish commits one item at a time so a failure leaves earlier items saved.
      // oxlint-disable-next-line no-await-in-loop
      for (const item of itemsToFinish(state.value)) await deps.store.finishItem(item.id);
      dispatch({ type: "commitDone" });
      closed = true;
      deps.scanner.stop();
      deps.notify(
        state.value.parcel.status === "received" ? "Веса обновлены" : "Товары приняты",
        "success",
      );
      deps.onComplete();
    } catch (err) {
      dispatch({
        type: "commitError",
        message: "Не удалось сохранить приёмку. Попробуйте ещё раз.",
      });
      console.error(err);
    }
  }

  function startScanning(): void {
    dispatch({ type: "startScanning" });
  }

  function startManual(): void {
    dispatch({ type: "startManual" });
  }

  function back(): void {
    dispatch({ type: "back" });
  }

  function scan(code: string): void {
    if (!code) return;
    dispatch({ type: "scan", code });
    const found = state.value.step !== "unknown";
    hint.value = found ? "Трек найден" : "Трек не найден в этой посылке";
    deps.onScan(found, code);
  }

  function choose(key: string): void {
    dispatch({ type: "choose", key });
  }

  function ticket(key: string): void {
    dispatch({ type: "ticket", key });
  }

  function nextSibling(): void {
    dispatch({ type: "nextSibling" });
  }

  function skip(): void {
    if (state.value.activeKey) dispatch({ type: "skip", key: state.value.activeKey });
  }

  function finish(): void {
    dispatch({ type: "finish" });
  }

  function toggleCamera(): void {
    cameraWanted.value = !cameraWanted.value;
    if (!cameraWanted.value) {
      deps.scanner.stop();
      cameraOn.value = false;
    }
    syncCamera();
  }

  function close(): void {
    closed = true;
    deps.scanner.stop();
    cameraOn.value = false;
  }

  return {
    state,
    facts,
    cameraOn,
    cameraWanted,
    error,
    hint,
    ready,
    startScanning,
    startManual,
    back,
    backToScan: startScanning,
    scan,
    choose,
    ticket,
    nextSibling,
    skip,
    weight,
    setLost,
    manualWeights,
    finish,
    confirm,
    toggleCamera,
    close,
    retry: () => retry?.(),
  };
}
