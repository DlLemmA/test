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
  itemsToFinish,
  receivingFacts,
  receivingReducer,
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

/** Everything the dialog renders, derived from flow state plus shell-only inputs. */
export type ReceivingScreenFacts = {
  progressText: string;
  progressWidth: string;
  hasShippingInfo: boolean;
  activeUnit: ReceivingUnit | null;
  activeItem: ParcelItem | null;
  activeCustomer: string;
  currentWeight: number | undefined;
  saveWeightLabel: string;
  confirmLabel: string;
  siblings: readonly { key: string; cls: string; label: string }[];
  itemUnitCount: number;
  hasSibling: boolean;
  choices: readonly { key: string; name: string; detail: string }[];
  manualItems: readonly {
    id: number;
    name: string;
    customer: string;
    lost: boolean;
    needle: string;
    hidden: boolean;
    units: readonly {
      key: string;
      idx: number;
      track: string;
      fieldId: string;
      value: number | string;
      label: string;
    }[];
  }[];
  /** Marks stay outside row facts so clearing an error never rebinds a typed value. */
  manualWeightTouched: ReadonlySet<string>;
  manualWeightInvalid: ReadonlySet<string>;
  ticketWeightTouched: boolean;
  ticketWeightError: boolean;
  manualError: string;
};

export type RawManualWeight = { key: string; raw: string; disabled?: boolean };

export type UseReceivingFlow = {
  state: ShallowRef<ReceivingState>;
  facts: ComputedRef<ReceivingFacts>;
  screen: ComputedRef<ReceivingScreenFacts>;
  cameraOn: Ref<boolean>;
  cameraWanted: Ref<boolean>;
  error: ShallowRef<ReceivingFlowError | null>;
  hint: Ref<string>;
  search: Ref<string>;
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
  /** Raw submits keep Number() and the gram rule in one in-process module. */
  submitTicketWeight(raw: string): Promise<void>;
  submitManualWeights(rows: readonly RawManualWeight[]): Promise<void>;
  clearTicketWeightError(): void;
  clearManualWeightError(key: string): void;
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
            const cls =
              candidate.key === activeUnit.key
                ? "is-current"
                : isUnitDone(state.value, candidate)
                  ? "is-done"
                  : "";
            return {
              key: candidate.key,
              cls,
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

    const pendingIds = new Set(
      state.value.units
        .filter(
          (unit) => !state.value.lost.has(unit.itemId) && !(state.value.weights.get(unit.key)! > 0),
        )
        .map((unit) => unit.itemId),
    );
    const listed = state.value.items.filter((item) =>
      state.value.units.some((unit) => unit.itemId === item.id),
    );
    const ordered = [
      ...listed.filter((item) => pendingIds.has(item.id)),
      ...listed.filter((item) => !pendingIds.has(item.id)),
    ];
    const term = search.value.trim().toLowerCase();
    const manualItems = ordered.map((item) => {
      const units = state.value.units.filter((unit) => unit.itemId === item.id);
      const itemLost = state.value.lost.has(item.id);
      const needle = `${item.name} ${customerName(item.customerId)} ${units
        .map((unit) => unit.track)
        .join(" ")}`.toLowerCase();
      return {
        id: item.id,
        name: item.name,
        customer: customerName(item.customerId),
        lost: itemLost,
        needle,
        hidden: !!term && !needle.includes(term),
        units: units.map((unit) => ({
          key: unit.key,
          idx: unit.idx,
          track: unit.track,
          fieldId: `mw_${unit.key.replace(":", "_")}`,
          value: state.value.weights.get(unit.key) ?? "",
          label: `Вес трека ${unit.idx + 1} товара ${item.name}`,
        })),
      };
    });

    return {
      progressText: `${facts.value.units - facts.value.remaining} / ${t(TRACK_FORMS, facts.value.units)} · ${facts.value.totalWeightG} г`,
      progressWidth: `${facts.value.units ? ((facts.value.units - facts.value.remaining) / facts.value.units) * 100 : 100}%`,
      hasShippingInfo: shippingInfoComplete(state.value.parcel),
      activeUnit: activeUnit ?? null,
      activeItem: activeItem ?? null,
      activeCustomer: activeItem ? customerName(activeItem.customerId) : "",
      currentWeight,
      saveWeightLabel: `${iconHtml.check} ${currentWeight ? "Перезаписать вес" : "Сохранить вес"}`,
      confirmLabel: `${iconHtml.check} ${facts.value.isRescan ? "Сохранить веса" : "Принять товары"}`,
      siblings,
      itemUnitCount,
      hasSibling: !!activeUnit && siblings.some((sibling) => sibling.key !== activeUnit.key),
      choices,
      manualItems,
      manualWeightTouched: manualWeightMarks.value.touched,
      manualWeightInvalid: manualWeightMarks.value.invalid,
      ticketWeightTouched: ticketWeight.value.touched,
      ticketWeightError: ticketWeight.value.error,
      manualError: manualError.value,
    };
  });
  const cameraOn = ref(false);
  const cameraWanted = ref(true);
  const error = shallowRef<ReceivingFlowError | null>(null);
  const hint = ref("Сканируйте трек-номер");
  const search = ref("");
  const ticketWeight = ref({ touched: false, error: false });
  const manualWeightMarks = shallowRef<{
    touched: ReadonlySet<string>;
    invalid: ReadonlySet<string>;
  }>({ touched: new Set(), invalid: new Set() });
  const manualError = ref("");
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
    syncCamera();
  }

  function syncCamera(): void {
    const shouldRun =
      !closed &&
      state.value.step === "scanning" &&
      state.value.mode === "camera" &&
      cameraWanted.value;
    if (shouldRun && !cameraOn.value) {
      // `isSecureContext` is absent in jsdom; only fail when it is explicitly false.
      if (typeof window !== "undefined" && window.isSecureContext === false) {
        cameraWanted.value = false;
        hint.value = "Камера недоступна";
        showError("Камера доступна только по HTTPS. Введите трек вручную.", "Списком", () => {
          hideError();
          startManual();
        });
        return;
      }
      cameraOn.value = true;
      hint.value = "Наведите камеру на штрихкод";
      const video = deps.video();
      if (video) {
        void deps.scanner
          .start(video, (code) => {
            if (cameraOn.value) scan(code);
          })
          .then(() => {
            hideError();
            clearCameraTimers();
            if (!cameraOn.value || state.value.step !== "scanning") return;
            noDecodeTimer = window.setTimeout(() => {
              noDecodeTimer = undefined;
              if (cameraOn.value && state.value.step === "scanning") {
                hint.value = "Не вижу штрихкод — поднесите ближе или введите трек";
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
            hint.value = "Камера недоступна";
            showError(describeCameraError(err), "Списком", () => {
              hideError();
              startManual();
            });
          });
      }
    } else if (!shouldRun && cameraOn.value) {
      clearCameraTimers();
      deps.scanner.stop();
      cameraOn.value = false;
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
        deps.onFocus("weight");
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

  function clearTicketWeightError(): void {
    if (!ticketWeight.value.touched && !ticketWeight.value.error) return;
    ticketWeight.value = { touched: false, error: false };
  }

  function clearManualWeightError(key: string): void {
    const { touched: wasTouched, invalid: wasInvalid } = manualWeightMarks.value;
    if (!wasTouched.has(key) && !wasInvalid.has(key) && manualError.value === "") return;
    const touched = new Set(wasTouched);
    const invalid = new Set(wasInvalid);
    touched.delete(key);
    invalid.delete(key);
    manualWeightMarks.value = { touched, invalid };
    manualError.value = "";
  }

  async function submitTicketWeight(raw: string): Promise<void> {
    const trimmed = raw.trim();
    const grams = Number(trimmed);
    if (trimmed === "" || !Number.isFinite(grams) || grams < 0) {
      ticketWeight.value = { touched: true, error: true };
      return;
    }
    ticketWeight.value = { touched: true, error: false };
    const key = state.value.activeKey;
    if (!key) return;
    await weight(key, grams);
  }

  async function submitManualWeights(rows: readonly RawManualWeight[]): Promise<void> {
    const touched = new Set<string>();
    const invalid = new Set<string>();
    const values: { key: string; grams: number }[] = [];
    for (const { key, raw, disabled } of rows) {
      const trimmed = raw.trim();
      if (!trimmed || disabled) continue;
      touched.add(key);
      const grams = Number(trimmed);
      if (!Number.isFinite(grams) || grams < 0) {
        invalid.add(key);
        continue;
      }
      if (state.value.weights.get(key) === grams && state.value.done.has(key)) continue;
      values.push({ key, grams });
    }
    manualWeightMarks.value = { touched, invalid };
    if (invalid.size > 0) {
      manualError.value = "Проверьте выделенные веса — число от 0 граммов.";
      return;
    }
    manualError.value = "";
    await manualWeights(values);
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
      clearCameraTimers();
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
      clearCameraTimers();
      deps.scanner.stop();
      cameraOn.value = false;
    }
    syncCamera();
  }

  function close(): void {
    closed = true;
    clearCameraTimers();
    deps.scanner.stop();
    cameraOn.value = false;
  }

  return {
    state,
    facts,
    screen,
    cameraOn,
    cameraWanted,
    error,
    hint,
    search,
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
    submitTicketWeight,
    submitManualWeights,
    clearTicketWeightError,
    clearManualWeightError,
    finish,
    confirm,
    toggleCamera,
    close,
    retry: () => retry?.(),
  };
}
