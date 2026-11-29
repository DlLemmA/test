// ============================================
// Parcel detail controller — the one place that owns orchestration:
// loading, optimistic overlays, action semantics, feedback and drawer state.
// It knows deps, not adapters; the view renders a screen and sends intents.
// ============================================

import { computed, reactive, shallowRef, type ShallowRef } from "vue";
import type { ParcelItemStatus } from "@/core/dbSchema";
import type { ToastType } from "@/core/state";
import type { PaymentDeps } from "@/features/payment/PaymentDeps";
import { usePayment } from "@/features/payment/usePayment";
import type { ParcelStatement } from "@/features/statements/service";
import { useAsyncView } from "@/features/shared/useAsyncView";
import type { Parcel, ParcelItem, ParcelItemUpdateInput } from "@/features/parcels/kernel/domain";
import { buildParcelDetailFacts, type ParcelDetailFacts } from "./model/ParcelDetailFacts";
import type { ParcelExportPhase } from "../export/exportParcel";

export type ItemFormStep = "main" | "tracks" | "weights";

export type ParcelDetailDeps = {
  loadStatement(parcelId: number): Promise<ParcelStatement | null>;
  receiveParcel(parcelId: number, boxWeightG: number, shippingCostBYN: number): Promise<Parcel>;
  markAsDoneParcel(parcelId: number): Promise<Parcel>;
  updateItem(itemId: number, input: ParcelItemUpdateInput): Promise<ParcelItem>;
  deleteItem(itemId: number): Promise<void>;
  payment: PaymentDeps;
  exportState: {
    readonly parcelId: number | null;
    readonly phase: ParcelExportPhase;
    readonly error: string;
  };
  exportParcel(parcel: Parcel): void;
  openReceiveFlow(parcel: Parcel, onComplete: () => void): void;
  notify(message: string, type: ToastType): void;
  navigateToParcels(): void;
  setCurrentParcel(id: number | null): void;
};

export type ParcelDetailFeedback = { message: string; retry: (() => void) | null };

export type ParcelDetailUi = {
  shipOpen: boolean;
  editOpen: boolean;
  moveOpen: boolean;
  moveItemId: number | null;
  wizardOpen: boolean;
  wizardItemId: number | null;
  wizardStep: ItemFormStep;
  deleteTarget: number | null;
};

/** Every screen interaction is one small intent; the module owns the rest. */
export type ParcelDetailIntent =
  | { type: "refresh" }
  | { type: "reload" }
  | { type: "retryFeedback" }
  | { type: "openShip" }
  | { type: "openEdit" }
  | { type: "receive" }
  | { type: "rescan" }
  | { type: "markDone" }
  | { type: "toggleGoods"; customerId: number; checked: boolean }
  | { type: "toggleShipping"; customerId: number }
  | { type: "toggleItemPayment"; itemId: number }
  | { type: "toggleTracksComplete"; itemId: number }
  | { type: "toggleLost"; itemId: number }
  | { type: "openWizard"; itemId: number | null; step: ItemFormStep }
  | { type: "openMove"; itemId: number }
  | { type: "openDelete"; itemId: number }
  | { type: "closeDelete" }
  | { type: "confirmDelete" }
  | { type: "exportStatement" };

export type ParcelDetailScreen = {
  readonly facts: ParcelDetailFacts | null;
  readonly feedback: ParcelDetailFeedback;
  readonly drawer: ParcelDetailUi;
  readonly export: { readonly busy: boolean; readonly label: string; readonly error: string };
};

export type ParcelDetailController = {
  phase: ShallowRef<"loading" | "ready" | "error">;
  refreshing: ShallowRef<boolean>;
  screen: ParcelDetailScreen;
  send(intent: ParcelDetailIntent): Promise<void>;
};

type RunOptions = {
  run: () => Promise<unknown>;
  errorCopy: string;
  preview?: () => void;
  retry?: () => void;
  success?: { message: string; type: ToastType };
};

export function useParcelDetail(parcelId: number, deps: ParcelDetailDeps): ParcelDetailController {
  const feedback = shallowRef<ParcelDetailFeedback>({ message: "", retry: null });
  const ui = reactive<ParcelDetailUi>({
    shipOpen: false,
    editOpen: false,
    moveOpen: false,
    moveItemId: null,
    wizardOpen: false,
    wizardItemId: null,
    wizardStep: "main",
    deleteTarget: null,
  });

  async function loadStatement(): Promise<ParcelStatement | null> {
    if (!Number.isInteger(parcelId) || parcelId <= 0) {
      deps.navigateToParcels();
      return null;
    }
    deps.setCurrentParcel(parcelId);
    const result = await deps.loadStatement(parcelId);
    if (result === null) {
      deps.setCurrentParcel(null);
      deps.navigateToParcels();
    }
    return result;
  }

  const asyncView = useAsyncView(loadStatement, (error) => console.error(error));

  const payment = usePayment({
    ...deps.payment,
    fail: (message, retry) => {
      feedback.value = { message, retry };
    },
    clearFeedback: () => {
      feedback.value = { message: "", retry: null };
    },
    refresh: asyncView.refresh,
    reload: asyncView.reload,
    snapshot: () => {
      const current = asyncView.data.value;
      if (!current) return null;
      return {
        paymentState: {
          itemPaid: new Map(Array.from(current.settlement.paidItems, (id) => [id, true])),
          shippingPaid: new Map(Array.from(current.settlement.paidDelivery, (id) => [id, true])),
        },
        selfCustomerId: current.customers.find((customer) => customer.isSelf)?.id,
      };
    },
    copy: {
      goodsError: "Не удалось изменить оплату",
      itemError: "Не удалось изменить оплату товара",
      shippingError: "Не удалось изменить оплату доставки",
    },
  });

  const facts = computed(() =>
    asyncView.data.value
      ? buildParcelDetailFacts(asyncView.data.value, payment.pendingPayment.value)
      : null,
  );
  const exportBusy = computed(
    () => deps.exportState.parcelId === facts.value?.parcel.id && deps.exportState.phase !== "idle",
  );
  const exportLabel = computed(() => {
    if (deps.exportState.parcelId !== facts.value?.parcel.id) return "Экспорт в Excel";
    switch (deps.exportState.phase) {
      case "preparing":
        return "Готовим Excel…";
      case "sharing":
        return "Отправляем файл…";
      case "downloading":
        return "Скачиваем…";
      default:
        return "Экспорт в Excel";
    }
  });
  const exportError = computed(() =>
    deps.exportState.parcelId === facts.value?.parcel.id ? deps.exportState.error : "",
  );

  function fail(message: string, retry?: () => void): void {
    feedback.value = { message, retry: retry ?? null };
  }

  async function run(options: RunOptions): Promise<void> {
    options.preview?.();
    try {
      await options.run();
      // Every successful mutation refetches quietly: the rendered subtree and
      // its scroll offset survive, and the thin progress bar reports the wait.
      await asyncView.refresh();
      feedback.value = { message: "", retry: null };
      if (options.success) deps.notify(options.success.message, options.success.type);
    } catch (error) {
      fail(options.errorCopy, options.retry);
      console.error(error);
    }
  }

  function openShip(): void {
    const current = facts.value;
    if (!current) return;
    if (current.shipBlockMessage) {
      fail(current.shipBlockMessage);
      return;
    }
    feedback.value = { message: "", retry: null };
    ui.shipOpen = true;
  }

  const receive = (): Promise<void> =>
    run({
      run: async () => {
        const current = facts.value;
        if (!current) return;
        const received = await deps.receiveParcel(
          current.parcel.id,
          current.parcel.boxWeightG || 0,
          current.parcel.shippingCostBYN || 0,
        );
        deps.openReceiveFlow(received, () => void asyncView.refresh());
      },
      errorCopy: "Не удалось отметить получение",
      retry: () => void receive(),
    });

  function rescan(): void {
    const current = facts.value;
    if (current) deps.openReceiveFlow(current.parcel, () => void asyncView.refresh());
  }

  const markDone = (): Promise<void> => {
    const current = facts.value;
    if (!current) return Promise.resolve();
    if (current.finishBlockMessage) {
      fail(current.finishBlockMessage);
      return Promise.resolve();
    }
    const targetId = current.parcel.id;
    return run({
      run: () => deps.markAsDoneParcel(targetId),
      errorCopy: "Не удалось завершить посылку",
      retry: () => void markDone(),
      success: { message: "Посылка завершена", type: "success" },
    });
  };

  const toggleGoods = async (customerId: number, checked: boolean): Promise<void> => {
    const current = facts.value;
    if (!current) return;
    const itemIds = current.items
      .filter((item) => item.customerId === customerId)
      .map((item) => item.id);
    await payment.setGoods(current.parcel.id, customerId, itemIds, checked);
  };

  const toggleShipping = async (customerId: number): Promise<void> => {
    const current = facts.value;
    if (!current || !current.settlement.deliveryInvoiced) return;
    if ((current.balances.get(customerId)?.delivery.owed ?? 0) <= 0) return;
    await payment.setShipping(
      current.parcel.id,
      customerId,
      !current.settlement.paidDelivery.has(customerId),
    );
  };

  const toggleItemPayment = async (itemId: number): Promise<void> => {
    const current = facts.value;
    const item = current?.items.find((candidate) => candidate.id === itemId);
    if (!current || !item) return;
    await payment.setItem(
      current.parcel.id,
      itemId,
      item.customerId,
      !current.settlement.paidItems.has(itemId),
    );
  };

  const toggleTracksComplete = (itemId: number): Promise<void> => {
    const item = facts.value?.items.find((candidate) => candidate.id === itemId);
    if (!item) return Promise.resolve();
    const next = !item.tracksCompleted;
    return run({
      run: () =>
        deps.updateItem(itemId, {
          tracksCompletedAt: next ? new Date().toISOString() : undefined,
        }),
      errorCopy: "Не удалось изменить отметку о треках",
      retry: () => void toggleTracksComplete(itemId),
      success: {
        message: next ? `${item.name} · треки заполнены` : `${item.name} · отметка с треков снята`,
        type: next ? "success" : "info",
      },
    });
  };

  const toggleLost = (itemId: number): Promise<void> => {
    const current = facts.value;
    const item = current?.items.find((candidate) => candidate.id === itemId);
    if (!current || !item) return Promise.resolve();
    const lost = item.status !== "lost";
    const status: ParcelItemStatus = lost
      ? "lost"
      : current.parcel.status === "received"
        ? "received"
        : "shipped";
    return run({
      run: () => deps.updateItem(itemId, { status }),
      errorCopy: "Не удалось изменить отметку о потере",
      retry: () => void toggleLost(itemId),
      success: {
        message: `${item.name} — ${lost ? "потерян" : "не потерян"}`,
        type: lost ? "warn" : "info",
      },
    });
  };

  function openWizard(itemId: number | null, step: ItemFormStep): void {
    ui.wizardItemId = itemId;
    ui.wizardStep = step;
    ui.wizardOpen = true;
  }

  function openMove(itemId: number): void {
    ui.moveItemId = itemId;
    ui.moveOpen = true;
  }

  function openDelete(itemId: number): void {
    ui.deleteTarget = itemId;
  }

  const confirmDelete = (): Promise<void> => {
    const id = ui.deleteTarget;
    if (id === null) return Promise.resolve();
    ui.deleteTarget = null;
    return run({
      run: () => deps.deleteItem(id),
      errorCopy: "Не удалось удалить товар",
      retry: () => openDelete(id),
      success: { message: "Товар удалён", type: "success" },
    });
  };

  function exportStatement(): void {
    const current = facts.value;
    if (current) deps.exportParcel(current.parcel);
  }

  function retryFeedback(): void {
    const retry = feedback.value.retry;
    feedback.value = { message: "", retry: null };
    retry?.();
  }

  function closeDelete(): void {
    ui.deleteTarget = null;
  }

  /**
   * One seam for every interaction. The view sends an intent; this module
   * decides what state, write, refetch and feedback it means.
   */
  async function send(intent: ParcelDetailIntent): Promise<void> {
    switch (intent.type) {
      case "refresh":
        return asyncView.refresh();
      case "reload":
        asyncView.reload();
        return;
      case "retryFeedback":
        retryFeedback();
        return;
      case "openShip":
        openShip();
        return;
      case "openEdit":
        feedback.value = { message: "", retry: null };
        ui.editOpen = true;
        return;
      case "receive":
        return receive();
      case "rescan":
        rescan();
        return;
      case "markDone":
        return markDone();
      case "toggleGoods":
        return toggleGoods(intent.customerId, intent.checked);
      case "toggleShipping":
        return toggleShipping(intent.customerId);
      case "toggleItemPayment":
        return toggleItemPayment(intent.itemId);
      case "toggleTracksComplete":
        return toggleTracksComplete(intent.itemId);
      case "toggleLost":
        return toggleLost(intent.itemId);
      case "openWizard":
        openWizard(intent.itemId, intent.step);
        return;
      case "openMove":
        openMove(intent.itemId);
        return;
      case "openDelete":
        openDelete(intent.itemId);
        return;
      case "closeDelete":
        closeDelete();
        return;
      case "confirmDelete":
        return confirmDelete();
      case "exportStatement":
        exportStatement();
        return;
    }
  }

  const screen: ParcelDetailScreen = reactive({
    get facts() {
      return facts.value;
    },
    get feedback() {
      return feedback.value;
    },
    drawer: ui,
    get export() {
      return {
        busy: exportBusy.value,
        label: exportLabel.value,
        error: exportError.value,
      };
    },
  });

  return {
    phase: asyncView.phase,
    refreshing: asyncView.refreshing,
    screen,
    send,
  };
}
