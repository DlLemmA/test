// ============================================
// Receiving flow — the deep module. It owns the reducer, every write, camera
// lifecycle and feedback. The Vue shell renders refs and calls named methods.
// ============================================

import { computed, ref, shallowRef, type ComputedRef, type Ref, type ShallowRef } from "vue";
import type { ToastType } from "@/core/state";
import { t } from "@/core/utils";
import { iconHtml } from "@/core/iconHtml";
import type { Customer } from "@/features/customers/kernel/domain";
import { customerLabel } from "@/features/customers/kernel/presentation/CustomerPresentation";
import { Parcel, shippingInfoComplete, type ParcelItem } from "@/features/parcels/kernel/domain";
import { TRACK_FORMS } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import {
  initialReceivingState,
  isUnitDone,
  receivingFacts,
  receivingReducer,
  unitsForTrack,
  weightsForItem,
  type ReceivingEvent,
  type ReceivingFacts,
  type ReceivingState,
  type ReceivingUnit,
} from "./model/Receiving";
import { describeCameraError, type Scanner } from "./adapters/scanner";

export interface ReceivingStore {
  load(parcelId: number): Promise<{ parcel: Parcel; items: ParcelItem[]; customers: Customer[] }>;
  saveWeights(itemId: number, weightsG: number[]): Promise<ParcelItem>;
  markLost(itemId: number): Promise<ParcelItem>;
  restoreItem(itemId: number): Promise<ParcelItem>;
}

export type ReceivingFlowError = { message: string; label: string };

export type ReceivingFlowDeps = {
  store: ReceivingStore;
  scanner: Scanner;
  notify(message: string, type: ToastType): void;
  video(): HTMLVideoElement | null;
  onScan(found: boolean, code: string): void;
  onWeightFocus(): void;
  onErrorFocus(): void;
};

export type TrackOption = {
  key: string;
  track: string;
  title: string;
  detail: string;
  search: string;
};

/** Everything the page renders, derived from flow state plus shell-only inputs. */
export type ReceivingScreenFacts = {
  progressText: string;
  progressWidth: string;
  hasShippingInfo: boolean;
  activeUnit: ReceivingUnit | null;
  activeItem: ParcelItem | null;
  activeCustomer: string;
  activeLost: boolean;
  currentWeight: number | undefined;
  saveWeightLabel: string;
  siblings: readonly { key: string; cls: string; label: string; unprocessed: boolean }[];
  itemUnitCount: number;
  hasSibling: boolean;
  choices: readonly { key: string; name: string; detail: string }[];
  trackOptions: readonly TrackOption[];
};

export type UseReceivingFlow = {
  state: ShallowRef<ReceivingState>;
  facts: ComputedRef<ReceivingFacts>;
  screen: ComputedRef<ReceivingScreenFacts>;
  cameraOn: Ref<boolean>;
  cameraWanted: Ref<boolean>;
  torchAvailable: Ref<boolean>;
  torchOn: Ref<boolean>;
  error: ShallowRef<ReceivingFlowError | null>;
  hint: Ref<string>;
  ready: Promise<void>;
  startScanning(): void;
  back(): void;
  scan(code: string): void;
  choose(key: string): void;
  ticket(key: string): void;
  nextSibling(): void;
  weight(key: string, grams: number): Promise<void>;
  setLost(itemId: number, lost: boolean): Promise<void>;
  affectedItemIds(key: string): number[];
  toggleCamera(): void;
  toggleTorch(): Promise<void>;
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

  function customerName(customerId: number): string {
    const customer = state.value.customers.find((entry) => entry.id === customerId);
    return customer ? customerLabel(customer) : "";
  }

  const screen = computed<ReceivingScreenFacts>(() => {
    const activeUnit = state.value.activeKey
      ? state.value.byKey.get(state.value.activeKey)
      : undefined;
    const activeItem = activeUnit
      ? state.value.items.find((item) => item.id === activeUnit.itemId)
      : undefined;
    const currentWeight = activeUnit ? state.value.weights.get(activeUnit.key) : undefined;
    const siblings = activeUnit
      ? state.value.units
          .filter((candidate) => candidate.itemId === activeUnit.itemId)
          .map((candidate) => {
            const candidateWeight = state.value.weights.get(candidate.key);
            const unprocessed = !isUnitDone(state.value, candidate);
            const cls =
              candidate.key === activeUnit.key ? "is-current" : !unprocessed ? "is-done" : "";
            return {
              key: candidate.key,
              cls,
              unprocessed,
              label: `${candidateWeight ? iconHtml.check : ""}${candidate.idx + 1}${candidateWeight ? ` · ${candidateWeight} г` : ""}`,
            };
          })
      : [];
    const itemUnitCount = activeUnit
      ? state.value.units.filter((candidate) => candidate.itemId === activeUnit.itemId).length
      : 0;
    const choices = state.value.choices.flatMap((key) => {
      const unit = state.value.byKey.get(key);
      if (!unit) return [];
      const item = state.value.items.find((entry) => entry.id === unit.itemId);
      if (!item) return [];
      const list = state.value.units.filter((candidate) => candidate.itemId === unit.itemId);
      const weightG = state.value.weights.get(unit.key);
      return [
        {
          key: unit.key,
          name: item.name,
          detail: `${customerName(item.customerId)} · ${unit.idx + 1}/${list.length}${weightG ? ` · ${weightG} г` : ""}`,
        },
      ];
    });
    const trackOptions = state.value.units
      .filter((unit) => !isUnitDone(state.value, unit))
      .map((unit) => {
        const item = state.value.items.find((entry) => entry.id === unit.itemId);
        const siblingsForItem = state.value.units.filter(
          (candidate) => candidate.itemId === unit.itemId,
        );
        const customer = item ? customerName(item.customerId) : "";
        return {
          key: unit.key,
          track: unit.track,
          title: item?.name ?? "Товар",
          detail: `${customer} · трек ${unit.idx + 1}/${siblingsForItem.length}`,
          search: `${unit.track} ${unit.norm} ${item?.name ?? ""} ${customer}`,
        };
      });

    return {
      progressText: `${facts.value.units - facts.value.remaining} / ${t(TRACK_FORMS, facts.value.units)} · ${facts.value.totalWeightG} г`,
      progressWidth: `${facts.value.units ? ((facts.value.units - facts.value.remaining) / facts.value.units) * 100 : 100}%`,
      hasShippingInfo: shippingInfoComplete(state.value.parcel),
      activeUnit: activeUnit ?? null,
      activeItem: activeItem ?? null,
      activeCustomer: activeItem ? customerName(activeItem.customerId) : "",
      activeLost: activeItem ? state.value.lost.has(activeItem.id) : false,
      currentWeight,
      saveWeightLabel: `${iconHtml.check} ${currentWeight ? "Перезаписать вес" : "Сохранить вес"}`,
      siblings,
      itemUnitCount,
      hasSibling: siblings.some(
        (sibling) => sibling.key !== activeUnit?.key && sibling.unprocessed,
      ),
      choices,
      trackOptions,
    };
  });

  const cameraOn = ref(false);
  const cameraWanted = ref(true);
  const torchAvailable = ref(false);
  const torchOn = ref(false);
  const error = shallowRef<ReceivingFlowError | null>(null);
  const hint = ref("Сканируйте трек-номер");
  let closed = false;
  let retry: (() => void) | null = null;
  let lastTicketKey: string | null = null;

  function resetTorch(): void {
    torchAvailable.value = false;
    torchOn.value = false;
  }

  const ready = deps.store.load(parcelId).then(({ parcel, items, customers }) => {
    state.value = initialReceivingState(parcel, items, customers);
  });

  function showError(message: string, label: string, action: () => void): void {
    error.value = { message, label };
    retry = action;
    deps.onErrorFocus();
  }

  function hideError(): void {
    error.value = null;
    retry = null;
  }

  const FRAME_CHECK_MS = 2500;
  const NO_DECODE_HINT_MS = 12_000;
  let frameCheckTimer: number | undefined;
  let noDecodeTimer: number | undefined;

  function clearCameraTimers(): void {
    if (frameCheckTimer !== undefined) {
      window.clearTimeout(frameCheckTimer);
      frameCheckTimer = undefined;
    }
    if (noDecodeTimer !== undefined) {
      window.clearTimeout(noDecodeTimer);
      noDecodeTimer = undefined;
    }
  }

  /** Retry is a user gesture: ask for the camera again and re-arm the checks. */
  function retryCamera(): void {
    hideError();
    deps.scanner.stop();
    clearCameraTimers();
    cameraOn.value = false;
    cameraWanted.value = true;
    resetTorch();
    syncCamera();
  }

  function syncCamera(): void {
    const video = deps.video();
    const shouldRun =
      !closed &&
      state.value.step === "scanning" &&
      cameraWanted.value &&
      facts.value.remaining > 0 &&
      video !== null;
    if (shouldRun && !cameraOn.value) {
      // `isSecureContext` is absent in jsdom; only fail when it is explicitly false.
      if (typeof window !== "undefined" && window.isSecureContext === false) {
        cameraWanted.value = false;
        hint.value = "Камера недоступна";
        showError(
          "Камера доступна только по HTTPS. Введите трек вручную.",
          "Повторить",
          retryCamera,
        );
        return;
      }
      cameraOn.value = true;
      resetTorch();
      hint.value = "Наведите камеру на штрихкод";
      void deps.scanner
        .start(video, (code) => {
          if (cameraOn.value) scan(code);
        })
        .then(() => {
          hideError();
          clearCameraTimers();
          if (!cameraOn.value || state.value.step !== "scanning") return;
          torchAvailable.value = deps.scanner.torchAvailable?.() ?? false;
          noDecodeTimer = window.setTimeout(() => {
            noDecodeTimer = undefined;
            if (cameraOn.value && state.value.step === "scanning") {
              hint.value = "Не вижу штрихкод. Попробуйте ближе или введите вручную";
            }
          }, NO_DECODE_HINT_MS);
          frameCheckTimer = window.setTimeout(() => {
            frameCheckTimer = undefined;
            if (!cameraOn.value || state.value.step !== "scanning") return;
            // A resolved start with no frames means the stream never painted.
            if (video.videoWidth === 0) {
              cameraWanted.value = false;
              deps.scanner.stop();
              cameraOn.value = false;
              resetTorch();
              hint.value = "Камера включена, но кадры не приходят";
              showError(
                "Камера включена, но кадры не приходят. Перезапустите камеру или введите трек вручную.",
                "Перезапустить",
                retryCamera,
              );
            }
          }, FRAME_CHECK_MS);
        })
        .catch((err: unknown) => {
          clearCameraTimers();
          cameraOn.value = false;
          cameraWanted.value = false;
          resetTorch();
          hint.value = "Камера недоступна";
          showError(describeCameraError(err), "Перезапустить", retryCamera);
        });
    } else if (!shouldRun && cameraOn.value) {
      clearCameraTimers();
      deps.scanner.stop();
      cameraOn.value = false;
      resetTorch();
    }
  }

  function dispatch(event: ReceivingEvent): void {
    const next = receivingReducer(state.value, event);
    if (next === state.value) return;
    state.value = next;
    if (state.value.step === "scanning") hint.value = "Сканируйте трек-номер";
    if (state.value.step === "ticket") {
      if (state.value.activeKey !== lastTicketKey) {
        lastTicketKey = state.value.activeKey;
        deps.onWeightFocus();
      }
    } else {
      // Forgetting the previous ticket makes a rescan of the same track focus
      // the weight field again.
      lastTicketKey = null;
    }
    syncCamera();
  }

  function itemName(itemId: number): string {
    return state.value.items.find((item) => item.id === itemId)?.name ?? "Товар";
  }

  function affectedItemIds(key: string): number[] {
    return [...new Set(unitsForTrack(state.value, key).map((unit) => unit.itemId))];
  }

  async function persistWeights(
    itemIds: readonly number[],
    onSuccess?: () => void,
  ): Promise<boolean> {
    try {
      const saved = await Promise.all(
        itemIds.map((itemId) =>
          deps.store.saveWeights(itemId, weightsForItem(state.value, itemId)),
        ),
      );
      for (const item of saved) dispatch({ type: "itemSaved", item });
      hideError();
      onSuccess?.();
      return true;
    } catch (err) {
      console.error(err);
      showError(
        "Не удалось сохранить вес. Проверьте соединение и попробуйте ещё раз.",
        "Повторить",
        () => {
          void persistWeights(itemIds, onSuccess);
        },
      );
      return false;
    }
  }

  async function weight(key: string, grams: number): Promise<void> {
    const unit = state.value.byKey.get(key);
    if (!unit) return;
    const itemIds = affectedItemIds(key);
    dispatch({ type: "weight", key, grams });
    await persistWeights(itemIds, () => {
      deps.notify(`${itemName(unit.itemId)} · ${unit.track} · ${grams} г сохранено`, "success");
    });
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

  function startScanning(): void {
    dispatch({ type: "startScanning" });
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

  function toggleCamera(): void {
    cameraWanted.value = !cameraWanted.value;
    if (!cameraWanted.value) {
      clearCameraTimers();
      deps.scanner.stop();
      cameraOn.value = false;
      resetTorch();
    }
    syncCamera();
  }

  async function toggleTorch(): Promise<void> {
    if (!cameraOn.value || !torchAvailable.value || !deps.scanner.setTorch) return;
    const next = !torchOn.value;
    try {
      await deps.scanner.setTorch(next);
      torchOn.value = next;
    } catch (err) {
      console.warn(err);
      deps.notify(
        next ? "Не удалось включить подсветку" : "Не удалось выключить подсветку",
        "warn",
      );
    }
  }

  function close(): void {
    closed = true;
    clearCameraTimers();
    deps.scanner.stop();
    cameraOn.value = false;
    resetTorch();
  }

  return {
    state,
    facts,
    screen,
    cameraOn,
    cameraWanted,
    torchAvailable,
    torchOn,
    error,
    hint,
    ready,
    startScanning,
    back,
    scan,
    choose,
    ticket,
    nextSibling,
    weight,
    setLost,
    affectedItemIds,
    toggleCamera,
    toggleTorch,
    close,
    retry: () => retry?.(),
  };
}
