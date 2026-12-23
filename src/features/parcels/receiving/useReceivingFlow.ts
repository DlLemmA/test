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
import { ITEM_FORMS, TRACK_FORMS } from "@/features/parcels/kernel/presentation/ParcelPresentation";
import {
  initialReceivingState,
  isTrackDone,
  receivingFacts,
  receivingReducer,
  trackUnits,
  unitKey,
  weightsForItem,
  type ReceivingEvent,
  type ReceivingFacts,
  type ReceivingState,
} from "./model/Receiving";
import { describeCameraError, type Scanner } from "./adapters/scanner";

export interface ReceivingStore {
  load(parcelId: number): Promise<{ parcel: Parcel; items: ParcelItem[]; customers: Customer[] }>;
  saveWeights(itemId: number, weightsG: number[]): Promise<ParcelItem>;
  saveLostTracks(itemId: number, lostTracks: boolean[]): Promise<ParcelItem>;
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

export type ReceivingTicketItem = {
  id: number;
  name: string;
  customer: string;
  quantity: number;
  /** Unit key (`itemId:idx`) whose weight field edits this good's share. */
  key: string;
  weight: number | undefined;
};

export type ReceivingLostTrack = {
  norm: string;
  track: string;
  title: string;
  detail: string;
  lost: boolean;
};

/** Everything the page renders, derived from flow state plus shell-only inputs. */
export type ReceivingScreenFacts = {
  progressText: string;
  progressWidth: string;
  hasShippingInfo: boolean;
  activeNorm: string | null;
  activeTrack: string;
  activeItems: readonly ReceivingTicketItem[];
  lostTracks: readonly ReceivingLostTrack[];
  currentWeight: number | undefined;
  splitCount: number;
  saveWeightLabel: string;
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
  weight(norm: string, grams: number): Promise<void>;
  weightShares(norm: string, shares: readonly { key: string; grams: number }[]): Promise<void>;
  setLost(norm: string, lost: boolean): Promise<void>;
  affectedItemIds(norm: string): number[];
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

  function itemById(itemId: number): ParcelItem | undefined {
    return state.value.items.find((entry) => entry.id === itemId);
  }

  function itemsForNorm(norm: string): ParcelItem[] {
    const seen = new Set<number>();
    const result: ParcelItem[] = [];
    for (const unit of trackUnits(state.value, norm)) {
      if (seen.has(unit.itemId)) continue;
      const item = itemById(unit.itemId);
      if (!item) continue;
      seen.add(unit.itemId);
      result.push(item);
    }
    return result;
  }

  const screen = computed<ReceivingScreenFacts>(() => {
    const activeNorm = state.value.activeNorm;
    const activeUnits = activeNorm ? trackUnits(state.value, activeNorm) : [];
    const activeTrack = activeUnits[0]?.track ?? "";
    const activeItems: ReceivingTicketItem[] = [];
    const seenItems = new Set<number>();
    for (const unit of activeUnits) {
      if (seenItems.has(unit.itemId)) continue;
      const item = itemById(unit.itemId);
      if (!item) continue;
      seenItems.add(unit.itemId);
      activeItems.push({
        id: item.id,
        name: item.name,
        customer: customerName(item.customerId),
        quantity: item.quantity,
        key: unit.key,
        weight: state.value.weights.get(unit.key),
      });
    }
    const hasWeight = activeUnits.some((unit) => state.value.weights.has(unit.key));
    const currentWeight = hasWeight
      ? activeUnits.reduce((total, unit) => total + (state.value.weights.get(unit.key) ?? 0), 0)
      : undefined;

    const lostTracks: ReceivingLostTrack[] = [];
    for (const [norm, units] of state.value.byNorm.entries()) {
      const first = units[0];
      if (!first) continue;
      // Scanned or weighed tracks are present in hand and cannot be lost.
      if (units.some((unit) => state.value.done.has(unit.key))) continue;
      const items = itemsForNorm(norm);
      lostTracks.push({
        norm,
        track: first.track,
        title: items.map((item) => item.name).join(", ") || "Товар",
        detail: [...new Set(items.map((item) => customerName(item.customerId)))].join(", "),
        lost: units.every((unit) => state.value.lost.has(unit.key)),
      });
    }

    const trackOptions = [...state.value.byNorm.entries()]
      .filter(([norm]) => !isTrackDone(state.value, norm))
      .flatMap(([norm, units]) => {
        const first = units[0];
        if (!first) return [];
        const items = itemsForNorm(norm);
        const names = items.map((item) => item.name).join(", ");
        const customers = [...new Set(items.map((item) => customerName(item.customerId)))].join(
          ", ",
        );
        return [
          {
            key: norm,
            track: first.track,
            title: names || "Товар",
            detail: customers,
            search: `${first.track} ${norm} ${names} ${customers}`,
          },
        ];
      });

    return {
      progressText: `${facts.value.processed} / ${t(TRACK_FORMS, facts.value.tracks)} · ${facts.value.totalWeightG} г`,
      progressWidth: `${facts.value.tracks ? (facts.value.processed / facts.value.tracks) * 100 : 100}%`,
      hasShippingInfo: shippingInfoComplete(state.value.parcel),
      activeNorm,
      activeTrack,
      activeItems,
      lostTracks,
      currentWeight,
      splitCount: activeItems.length,
      saveWeightLabel: `${iconHtml.check} ${currentWeight != null ? "Перезаписать вес" : "Сохранить вес"}`,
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
  let lastTicketNorm: string | null = null;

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
      if (state.value.activeNorm !== lastTicketNorm) {
        lastTicketNorm = state.value.activeNorm;
        deps.onWeightFocus();
      }
    } else {
      // Forgetting the previous ticket makes a rescan of the same track focus
      // the weight field again.
      lastTicketNorm = null;
    }
    syncCamera();
  }

  function itemName(itemId: number): string {
    return state.value.items.find((item) => item.id === itemId)?.name ?? "Товар";
  }

  function affectedItemIds(norm: string): number[] {
    return [...new Set(trackUnits(state.value, norm).map((unit) => unit.itemId))];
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

  async function syncWeights(norm: string, total: number, onSuccess?: () => void): Promise<void> {
    const itemIds = affectedItemIds(norm);
    await persistWeights(itemIds, () => {
      const unit = trackUnits(state.value, norm)[0];
      const track = unit?.track ?? norm;
      const message =
        itemIds.length > 1
          ? `Трек ${track} · ${total} г — вес разделён на ${t(ITEM_FORMS, itemIds.length)}`
          : `${itemName(unit?.itemId ?? 0)} · ${track} · ${total} г сохранено`;
      deps.notify(message, "success");
      onSuccess?.();
    });
  }

  async function weight(norm: string, grams: number): Promise<void> {
    const unit = trackUnits(state.value, norm)[0];
    if (!unit) return;
    dispatch({ type: "weight", norm, grams });
    await syncWeights(norm, grams);
  }

  async function weightShares(
    norm: string,
    shares: readonly { key: string; grams: number }[],
  ): Promise<void> {
    const matched = trackUnits(state.value, norm);
    if (!matched.length) return;
    if (
      shares.length !== matched.length ||
      shares.some(
        (share) =>
          !matched.some((unit) => unit.key === share.key) ||
          !Number.isFinite(share.grams) ||
          share.grams < 0,
      )
    ) {
      return;
    }
    const total = shares.reduce((sum, share) => sum + share.grams, 0);
    dispatch({ type: "shares", norm, shares });
    await syncWeights(norm, total);
  }

  async function setLost(norm: string, lost: boolean): Promise<void> {
    const matched = trackUnits(state.value, norm);
    const unit = matched[0];
    if (!unit) return;
    // A scanned or weighed track was physically in hand and cannot be lost.
    if (matched.some((entry) => state.value.done.has(entry.key))) return;
    const itemIds = affectedItemIds(norm);
    const matchedKeys = new Set(matched.map((entry) => entry.key));
    try {
      const saved = await Promise.all(
        itemIds.map((itemId) => {
          const item = itemById(itemId);
          if (!item) return Promise.resolve(null);
          const lostTracks = item.trackNumbers.map((_, idx) => {
            const key = unitKey(itemId, idx);
            return matchedKeys.has(key) ? lost : state.value.lost.has(key);
          });
          return deps.store.saveLostTracks(itemId, lostTracks);
        }),
      );
      dispatch({ type: lost ? "lost" : "restore", norm });
      for (const item of saved) {
        if (item) dispatch({ type: "itemSaved", item });
      }
      hideError();
      deps.notify(`${unit.track} — ${lost ? "потерян" : "не потерян"}`, lost ? "warn" : "info");
    } catch (err) {
      console.error(err);
      showError(
        lost
          ? "Не удалось отметить трек потерянным. Попробуйте ещё раз."
          : "Не удалось вернуть трек. Попробуйте ещё раз.",
        "Повторить",
        () => {
          void setLost(norm, lost);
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
    weight,
    weightShares,
    setLost,
    affectedItemIds,
    toggleCamera,
    toggleTorch,
    close,
    retry: () => retry?.(),
  };
}
