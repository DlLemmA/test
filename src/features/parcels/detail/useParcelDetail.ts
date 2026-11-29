// ============================================
// Parcel detail controller — the one place that owns orchestration:
// loading, optimistic overlays, action semantics, feedback and drawer state.
// It knows deps, not adapters; the view renders a screen and calls named methods.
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
  refresh(): Promise<void>;
  reload(): void;
  retryFeedback(): void;
  openShip(): void;
  openEdit(): void;
  receive(): Promise<void>;
  rescan(): void;
  markDone(): Promise<void>;
  toggleGoods(customerId: number, checked: boolean): Promise<void>;
  toggleShipping(customerId: number): Promise<void>;
  toggleItemPayment(itemId: number): Promise<void>;
  toggleTracksComplete(itemId: number): Promise<void>;
  toggleLost(itemId: number): Promise<void>;
  openWizard(itemId: number | null, step: ItemFormStep): void;
  openMove(itemId: number): void;
  openDelete(itemId: number): void;
  closeDelete(): void;
  confirmDelete(): Promise<void>;
  exportStatement(): void;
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

  function openEdit(): void {
    feedback.value = { message: "", retry: null };
    ui.editOpen = true;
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
    refresh: asyncView.refresh,
    reload: asyncView.reload,
    retryFeedback,
    openShip,
    openEdit,
    receive,
    rescan,
    markDone,
    toggleGoods,
    toggleShipping,
    toggleItemPayment,
    toggleTracksComplete,
    toggleLost,
    openWizard,
    openMove,
    openDelete,
    closeDelete,
    confirmDelete,
    exportStatement,
  };
}
