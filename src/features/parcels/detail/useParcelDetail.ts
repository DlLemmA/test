// ============================================
// Parcel detail controller — the one place that owns orchestration:
// loading, optimistic overlays, action semantics, feedback and drawer state.
// It knows deps, not adapters; the view renders a screen and calls named methods.
// ============================================

import { computed, reactive, shallowRef, type ShallowRef } from "vue";
import { useQuery } from "@pinia/colada";
import { parcelKeys } from "@/core/queryKeys";
import type { ParcelItemStatus } from "@/core/dbSchema";
import type { ToastType } from "@/core/state";
import type { Customer } from "@/features/customers/kernel/domain";
import type { PaymentDeps } from "@/features/payment/PaymentDeps";
import { paymentRead } from "@/features/payment/paymentFacts";
import { usePayment } from "@/features/payment/usePayment";
import type { ParcelStatement } from "@/features/statements/service";
import type {
  Parcel,
  ParcelItem,
  ParcelItemBatchCreateInput,
  ParcelItemUpdateInput,
  ParcelUpdateInput,
} from "@/features/parcels/kernel/domain";
import { buildParcelDetailFacts, type ParcelDetailFacts } from "./model/ParcelDetailFacts";
import type { ItemFormStep } from "./model/ItemRowFacts";
import { useParcelComment, type ParcelCommentUseCase } from "./useParcelComment";
import type { ParcelExportView } from "../export/ParcelExport";

export type { ItemFormStep } from "./model/ItemRowFacts";

/** The form sends a typed draft; the controller decides which command it means. */
export type ItemFormSaveInput = {
  itemId: number | null;
  fields: ParcelItemBatchCreateInput;
  trackNumbers?: string[];
  weightsG?: number[];
  tracksCompleted?: boolean;
};

export type FormSaveResult = { ok: true } | { ok: false; message: string };

export type ParcelDetailDeps = {
  loadStatement(parcelId: number): Promise<ParcelStatement | null>;
  receiveParcel(parcelId: number, boxWeightG: number, shippingCostBYN: number): Promise<Parcel>;
  markAsDoneParcel(parcelId: number): Promise<Parcel>;
  updateParcel(parcelId: number, input: ParcelUpdateInput): Promise<Parcel>;
  shipParcel(parcelId: number, boxWeightG: number, shippingCostBYN: number): Promise<Parcel>;
  updateItem(itemId: number, input: ParcelItemUpdateInput): Promise<ParcelItem>;
  createItems(
    parcelId: number,
    items: readonly ParcelItemBatchCreateInput[],
  ): Promise<ParcelItem[]>;
  moveItem(itemId: number, targetParcelId: number): Promise<ParcelItem>;
  deleteItem(itemId: number): Promise<void>;
  loadItem(itemId: number): Promise<ParcelItem | null>;
  loadCustomers(): Promise<Customer[]>;
  loadDraftParcels(): Promise<Parcel[]>;
  payment: PaymentDeps;
  exportView(parcelId: number | null): ParcelExportView;
  exportParcel(parcel: Parcel): void;
  navigateToProcess(parcelId: number): void;
  navigateToTracks(parcelId: number): void;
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
  wizardLoading: boolean;
  wizardItem: ParcelItem | null;
  wizardCustomers: readonly Customer[];
  moveLoading: boolean;
  moveTargets: readonly Parcel[];
  deleteTarget: number | null;
};

/** The note as the view sees it: a bindable value plus its feedback. */
export type ParcelCommentView = {
  value: string;
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly error: string;
};

export type ParcelDetailScreen = {
  readonly facts: ParcelDetailFacts | null;
  readonly feedback: ParcelDetailFeedback;
  readonly drawer: ParcelDetailUi;
  readonly comment: ParcelCommentView;
  readonly export: ParcelExportView;
};

export type ParcelDetailController = {
  phase: ShallowRef<"loading" | "ready" | "error">;
  refreshing: ShallowRef<boolean>;
  screen: ParcelDetailScreen;
  refresh(): Promise<void>;
  reload(): void;
  retryFeedback(): void;
  openShip(): void;
  openTracks(): void;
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
  saveParcel(input: ParcelUpdateInput): Promise<FormSaveResult>;
  saveImagePath(path: string | null): Promise<FormSaveResult>;
  saveComment(text: string): Promise<boolean>;
  shipParcel(boxWeightG: number, shippingCostBYN: number): Promise<FormSaveResult>;
  moveItem(itemId: number, targetParcelId: number): Promise<FormSaveResult>;
  noMoveTargets(): void;
  saveItem(input: ItemFormSaveInput): Promise<FormSaveResult>;
};

function commentScreen(comment: ParcelCommentUseCase): ParcelCommentView {
  return reactive({
    get value() {
      return comment.value.value;
    },
    set value(text: string) {
      comment.setDraft(text);
    },
    get dirty() {
      return comment.dirty.value;
    },
    get saving() {
      return comment.saving.value;
    },
    get error() {
      return comment.error.value;
    },
  });
}

type RunOptions = {
  run: () => Promise<unknown>;
  errorCopy: string;
  preview?: () => void;
  retry?: () => void;
  success?: { message: string; type: ToastType };
};

type FormRunOptions = {
  run: () => Promise<unknown>;
  errorCopy: string;
  success: { message: string; type: ToastType };
  close?: () => void;
  describeError?: (error: unknown) => string;
  notifyError?: boolean;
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
    wizardLoading: false,
    wizardItem: null,
    wizardCustomers: [],
    moveLoading: false,
    moveTargets: [],
    deleteTarget: null,
  });

  const phase = shallowRef<"loading" | "ready" | "error">("loading");
  const refreshing = shallowRef(false);
  const validId = Number.isInteger(parcelId) && parcelId > 0;
  const query = useQuery({
    key: () => parcelKeys.detail(parcelId),
    query: async () => {
      if (!validId) return null;
      return deps.loadStatement(parcelId);
    },
    enabled: false,
  });
  const loaded = computed(() => query.data.value ?? null);

  async function refresh(): Promise<void> {
    const first = phase.value !== "ready";
    if (first) phase.value = "loading";
    else refreshing.value = true;
    try {
      await query.refetch();
      if (query.error.value) throw query.error.value;
      const current = query.data.value ?? null;
      if (current === null) {
        deps.setCurrentParcel(null);
        deps.navigateToParcels();
      }
      phase.value = "ready";
    } catch (error) {
      if (first) phase.value = "error";
      console.error(error);
    } finally {
      refreshing.value = false;
    }
  }

  function reload(): void {
    void refresh();
  }

  const payment = usePayment({
    ...deps.payment,
    fail: (message, retry) => {
      feedback.value = { message, retry };
    },
    clearFeedback: () => {
      feedback.value = { message: "", retry: null };
    },
    refresh,
    reload,
    snapshot: () => {
      const current = loaded.value;
      return current ? paymentRead(current, null).snapshot() : null;
    },
    copy: {
      goodsError: "Не удалось изменить оплату",
      itemError: "Не удалось изменить оплату товара",
      shippingError: "Не удалось изменить оплату доставки",
    },
  });

  const facts = computed(() =>
    loaded.value ? buildParcelDetailFacts(loaded.value, payment.pendingPayment.value) : null,
  );

  function saveImagePath(path: string | null): Promise<FormSaveResult> {
    const current = facts.value;
    if (!current) return Promise.resolve({ ok: false, message: "Посылка не загружена" });
    return runForm({
      run: () => deps.updateParcel(current.parcel.id, { imagePath: path }),
      errorCopy: "Не удалось сохранить фото. Проверьте соединение и попробуйте ещё раз.",
      success: { message: path ? "Фото сохранено" : "Фото удалено", type: "success" },
    });
  }

  const comment = useParcelComment({
    parcelId: () => facts.value?.parcel.id ?? null,
    saved: () => facts.value?.parcel.comment ?? "",
    updateParcel: deps.updateParcel,
    notify: deps.notify,
    refresh,
  });
  const commentView = commentScreen(comment);

  const exportView = computed(() => deps.exportView(facts.value?.parcel.id ?? null));

  function fail(message: string, retry?: () => void): void {
    feedback.value = { message, retry: retry ?? null };
  }

  function closeWizard(): void {
    ui.wizardOpen = false;
  }

  async function run(options: RunOptions): Promise<void> {
    options.preview?.();
    try {
      await options.run();
      // Every successful mutation refetches quietly: the rendered subtree and
      // its scroll offset survive, and the thin progress bar reports the wait.
      await refresh();
      feedback.value = { message: "", retry: null };
      if (options.success) deps.notify(options.success.message, options.success.type);
    } catch (error) {
      fail(options.errorCopy, options.retry);
      console.error(error);
    }
  }

  async function runForm(options: FormRunOptions): Promise<FormSaveResult> {
    try {
      await options.run();
      options.close?.();
      deps.notify(options.success.message, options.success.type);
      // The form is already closed; the refetch stays quiet behind it.
      await refresh();
      return { ok: true };
    } catch (error) {
      console.error(error);
      const message = options.describeError?.(error) ?? options.errorCopy;
      if (options.notifyError) deps.notify(message, "error");
      return { ok: false, message };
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

  function openTracks(): void {
    const current = facts.value;
    if (current) deps.navigateToTracks(current.parcel.id);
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
        deps.navigateToProcess(received.id);
      },
      errorCopy: "Не удалось отметить получение",
      retry: () => void receive(),
    });

  function rescan(): void {
    const current = facts.value;
    if (current) deps.navigateToProcess(current.parcel.id);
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
    await payment.setGoods(
      current.parcel.id,
      customerId,
      [...current.payment.forCustomer(customerId).itemIds],
      checked,
    );
  };

  const toggleShipping = async (customerId: number): Promise<void> => {
    const current = facts.value;
    if (!current) return;
    const customerPayment = current.payment.forCustomer(customerId);
    if (!customerPayment.deliveryInvoiced || customerPayment.share.delivery.owed <= 0) return;
    await payment.setShipping(current.parcel.id, customerId, !customerPayment.deliveryPaid);
  };

  const toggleItemPayment = async (itemId: number): Promise<void> => {
    const current = facts.value;
    const item = current?.items.find((candidate) => candidate.id === itemId);
    const itemPayment = current?.payment.item(itemId);
    if (!current || !item || !itemPayment) return;
    await payment.setItem(current.parcel.id, itemId, item.customerId, !itemPayment.paid);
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
    const nextStatus: ParcelItemStatus = lost
      ? "lost"
      : current.parcel.status === "received"
        ? "received"
        : "shipped";
    return run({
      run: () => deps.updateItem(itemId, { status: nextStatus }),
      errorCopy: "Не удалось изменить отметку о потере",
      retry: () => void toggleLost(itemId),
      success: {
        message: `${item.name} — ${lost ? "потерян" : "не потерян"}`,
        type: lost ? "warn" : "info",
      },
    });
  };

  let wizardLoad = 0;
  function openWizard(itemId: number | null, step: ItemFormStep): void {
    const load = ++wizardLoad;
    ui.wizardItemId = itemId;
    ui.wizardStep = step;
    ui.wizardOpen = true;
    ui.wizardLoading = true;
    ui.wizardItem = null;
    ui.wizardCustomers = [];
    void Promise.all([
      itemId === null ? Promise.resolve(null) : deps.loadItem(itemId),
      deps.loadCustomers(),
    ])
      .then(([item, customers]) => {
        if (load !== wizardLoad) return;
        ui.wizardItem = item;
        ui.wizardCustomers = customers;
      })
      .catch((error) => console.error(error))
      .finally(() => {
        if (load === wizardLoad) ui.wizardLoading = false;
      });
  }

  let moveLoad = 0;
  function openMove(itemId: number): void {
    const load = ++moveLoad;
    ui.moveItemId = itemId;
    ui.moveOpen = true;
    ui.moveLoading = true;
    ui.moveTargets = [];
    void Promise.all([deps.loadItem(itemId), deps.loadDraftParcels()])
      .then(([item, parcels]) => {
        if (load !== moveLoad) return;
        ui.moveTargets = parcels.filter(
          (parcel) => parcel.id !== item?.parcelId && parcel.status === "draft",
        );
        if (ui.moveTargets.length === 0) noMoveTargets();
      })
      .catch((error) => console.error(error))
      .finally(() => {
        if (load === moveLoad) ui.moveLoading = false;
      });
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

  function saveParcel(input: ParcelUpdateInput): Promise<FormSaveResult> {
    const current = facts.value;
    if (!current) return Promise.resolve({ ok: false, message: "Посылка не загружена" });
    return runForm({
      run: () => deps.updateParcel(current.parcel.id, input),
      errorCopy: "Не удалось сохранить посылку. Проверьте соединение и попробуйте ещё раз.",
      success: { message: "Посылка сохранена", type: "success" },
      close: () => {
        ui.editOpen = false;
      },
    });
  }

  function shipParcel(boxWeightG: number, shippingCostBYN: number): Promise<FormSaveResult> {
    const current = facts.value;
    if (!current) return Promise.resolve({ ok: false, message: "Посылка не загружена" });
    return runForm({
      run: () => deps.shipParcel(current.parcel.id, boxWeightG, shippingCostBYN),
      errorCopy: "Не удалось отправить посылку. Проверьте соединение и попробуйте ещё раз.",
      success: { message: "Посылка отправлена", type: "success" },
      close: () => {
        ui.shipOpen = false;
      },
    });
  }

  function moveItem(itemId: number, targetParcelId: number): Promise<FormSaveResult> {
    return runForm({
      run: () => deps.moveItem(itemId, targetParcelId),
      errorCopy: "Ошибка",
      describeError: (error) => (error instanceof Error ? error.message : "Ошибка"),
      notifyError: true,
      success: { message: "Товар перемещён", type: "success" },
      close: () => {
        ui.moveOpen = false;
      },
    });
  }

  function noMoveTargets(): void {
    ui.moveOpen = false;
    deps.notify("Нет других черновиков для перемещения", "warn");
  }

  function saveItem(input: ItemFormSaveInput): Promise<FormSaveResult> {
    const current = facts.value;
    if (!current) return Promise.resolve({ ok: false, message: "Посылка не загружена" });
    const errorCopy = "Не удалось сохранить товар. Проверьте соединение и попробуйте ещё раз.";
    const success = { message: "Товар сохранён", type: "success" as const };
    if (input.itemId === null) {
      return runForm({
        run: () => deps.createItems(current.parcel.id, [input.fields]),
        errorCopy,
        success,
        close: closeWizard,
      });
    }
    const itemId = input.itemId;
    const update: ParcelItemUpdateInput = { ...input.fields };
    if (input.trackNumbers !== undefined) update.trackNumbers = input.trackNumbers;
    if (input.weightsG !== undefined) update.weightsG = input.weightsG;
    return runForm({
      run: async () => {
        await deps.updateItem(itemId, update);
        if (input.tracksCompleted !== undefined) {
          await deps.updateItem(itemId, {
            tracksCompletedAt: input.tracksCompleted ? new Date().toISOString() : undefined,
          });
        }
      },
      errorCopy,
      success,
      close: closeWizard,
    });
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
    comment: commentView,
    get export() {
      return exportView.value;
    },
  });

  return {
    phase,
    refreshing,
    screen,
    refresh,
    reload,
    retryFeedback,
    openShip,
    openTracks,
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
    saveParcel,
    saveImagePath,
    saveComment: comment.save,
    shipParcel,
    moveItem,
    noMoveTargets,
    saveItem,
  };
}
