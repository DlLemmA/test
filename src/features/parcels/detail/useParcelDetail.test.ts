// @vitest-environment jsdom
import { createApp } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { PiniaColada } from "@pinia/colada";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ValidationError } from "@/core/validation";
import { Customer } from "@/features/customers/kernel/domain";
import type { StatementData } from "@/features/statements/domain/Statement";
import { buildParcelStatement } from "@/features/statements/domain/Statement";
import type { ParcelStatement } from "@/features/statements/service";
import type { PaymentWrites } from "@/features/payment/usePayment";
import { Parcel } from "@/features/parcels/kernel/domain/Parcel";
import { ParcelItem } from "@/features/parcels/kernel/domain/ParcelItem";
import {
  useParcelDetail,
  type ParcelDetailController,
  type ParcelDetailDeps,
} from "./useParcelDetail";

const CREATED_AT = "2026-11-23T00:00:00.000Z";

function data(secondWeightsG = JSON.stringify([120])): StatementData {
  return {
    customers: [
      Customer.fromPersistence({ id: 1, name: "Я", autoPaid: true }),
      Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false }),
    ],
    parcels: [
      Parcel.fromPersistence({
        id: 1,
        status: "received",
        boxWeightG: 300,
        shippingCostBYN: 30,
        createdAt: CREATED_AT,
      }),
    ],
    items: [
      ParcelItem.fromPersistence({
        id: 10,
        parcelId: 1,
        name: "Товар Я",
        priceCNY: 100,
        priceBYN: 100,
        quantity: 1,
        unit: "pcs",
        customerId: 1,
        trackNumbers: JSON.stringify(["A10"]),
        weightsG: JSON.stringify([100]),
        status: "received",
        createdAt: CREATED_AT,
      }),
      ParcelItem.fromPersistence({
        id: 11,
        parcelId: 1,
        name: "Товар Кати",
        priceCNY: 200,
        priceBYN: 200,
        quantity: 1,
        unit: "pcs",
        customerId: 2,
        trackNumbers: JSON.stringify(["B11"]),
        weightsG: secondWeightsG,
        status: "received",
        createdAt: CREATED_AT,
      }),
    ],
    payments: [],
  };
}

function statement(secondWeightsG?: string): ParcelStatement {
  return buildParcelStatement(data(secondWeightsG), 1)!;
}

function makeDeps(overrides: Partial<ParcelDetailDeps> = {}): ParcelDetailDeps {
  return {
    loadStatement: vi.fn<ParcelDetailDeps["loadStatement"]>(async () => statement()),
    receiveParcel: vi.fn<ParcelDetailDeps["receiveParcel"]>(async () => statement().parcel),
    markAsDoneParcel: vi.fn<ParcelDetailDeps["markAsDoneParcel"]>(async () => statement().parcel),
    updateParcel: vi.fn<ParcelDetailDeps["updateParcel"]>(async (_id, input) =>
      statement().parcel.update(input),
    ),
    shipParcel: vi.fn<ParcelDetailDeps["shipParcel"]>(async () => statement().parcel),
    updateItem: vi.fn<ParcelDetailDeps["updateItem"]>(async (_id, input) =>
      statement().items[0]!.update(input),
    ),
    createItems: vi.fn<ParcelDetailDeps["createItems"]>(async () => statement().items),
    moveItem: vi.fn<ParcelDetailDeps["moveItem"]>(async () => statement().items[0]!),
    deleteItem: vi.fn<ParcelDetailDeps["deleteItem"]>(async () => undefined),
    loadItem: vi.fn<ParcelDetailDeps["loadItem"]>(
      async (itemId) => data().items.find((item) => item.id === itemId) ?? null,
    ),
    loadCustomers: vi.fn<ParcelDetailDeps["loadCustomers"]>(async () => data().customers),
    loadDraftParcels: vi.fn<ParcelDetailDeps["loadDraftParcels"]>(async () => [
      Parcel.fromPersistence({
        id: 2,
        status: "draft",
        boxWeightG: 0,
        shippingCostBYN: 0,
        createdAt: CREATED_AT,
      }),
    ]),
    payment: {
      writes: {
        setGoods: vi.fn<PaymentWrites["setGoods"]>(async () => []),
        setItem: vi.fn<PaymentWrites["setItem"]>(async () => undefined),
        setShipping: vi.fn<PaymentWrites["setShipping"]>(async () => undefined),
      },
      notify: vi.fn<ParcelDetailDeps["payment"]["notify"]>(),
    },
    exportView: vi.fn<ParcelDetailDeps["exportView"]>(() => ({
      busy: false,
      label: "Экспорт в Excel",
      error: "",
    })),
    exportParcel: vi.fn<ParcelDetailDeps["exportParcel"]>(),
    navigateToProcess: vi.fn<ParcelDetailDeps["navigateToProcess"]>(),
    navigateToTracks: vi.fn<ParcelDetailDeps["navigateToTracks"]>(),
    notify: vi.fn<ParcelDetailDeps["notify"]>(),
    navigateToParcels: vi.fn<ParcelDetailDeps["navigateToParcels"]>(),
    setCurrentParcel: vi.fn<ParcelDetailDeps["setCurrentParcel"]>(),
    ...overrides,
  };
}

function mount(deps = makeDeps()) {
  const app = createApp({
    setup() {
      return { view: useParcelDetail(1, deps) };
    },
    render: () => null,
  });
  const pinia = createPinia();
  app.use(pinia);
  app.use(PiniaColada);
  setActivePinia(pinia);
  const container = document.createElement("div");
  const vm = app.mount(container) as unknown as { view: ParcelDetailController };
  return { view: vm.view, deps, stop: () => app.unmount() };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useParcelDetail", () => {
  it("navigates to the tracks screen through the seam", async () => {
    const { view, deps, stop } = mount();
    await view.refresh();

    view.openTracks();

    expect(deps.navigateToTracks).toHaveBeenCalledWith(1);
    stop();
  });

  it("writes through a quiet refetch instead of swapping in the skeleton", async () => {
    const phasesAtLoad: string[] = [];
    let view!: ParcelDetailController;
    const deps = makeDeps();
    deps.loadStatement = vi.fn<ParcelDetailDeps["loadStatement"]>(async () => {
      phasesAtLoad.push(view.phase.value);
      return statement();
    });
    const mounted = mount(deps);
    view = mounted.view;

    await view.refresh();
    await view.toggleTracksComplete(11);

    expect(deps.updateItem).toHaveBeenCalledWith(11, {
      tracksCompletedAt: expect.any(String),
    });
    expect(deps.loadStatement).toHaveBeenCalledTimes(2);
    expect(phasesAtLoad).toEqual(["loading", "ready"]);
    expect(view.phase.value).toBe("ready");
    expect(deps.notify).toHaveBeenCalledWith("Товар Кати · треки заполнены", "success");
    mounted.stop();
  });

  it("rolls a failed payment preview back and keeps the message inline", async () => {
    const deps = makeDeps();
    deps.payment.writes.setGoods = vi.fn<PaymentWrites["setGoods"]>(async () => {
      throw new Error("сеть недоступна");
    });
    const { view, stop } = mount(deps);
    await view.refresh();
    const paidBefore = view.screen.facts!.settlement.paidItems.has(11);

    await view.toggleGoods(2, true);

    expect(deps.payment.writes.setGoods).toHaveBeenCalledWith(1, 2, [11], true);
    expect(view.screen.feedback.message).toBe("Не удалось изменить оплату");
    expect(view.screen.facts!.settlement.paidItems.has(11)).toBe(paidBefore);
    expect(deps.notify).not.toHaveBeenCalled();
    stop();
  });

  it("blocks finish before calling the write command when weights are missing", async () => {
    const deps = makeDeps();
    deps.loadStatement = vi.fn<ParcelDetailDeps["loadStatement"]>(async () => statement("[]"));
    const { view, stop } = mount(deps);
    await view.refresh();

    expect(view.screen.facts?.finishHint).toBe("Взвесьте все треки или отметьте товар потерянным");
    await view.markDone();

    expect(deps.markAsDoneParcel).not.toHaveBeenCalled();
    expect(view.screen.feedback.message).toContain("Нельзя завершить");
    expect(view.screen.feedback.message).toContain("Товар Кати");
    stop();
  });

  it("reopens the delete drawer when the inline retry is used", async () => {
    const deps = makeDeps({
      deleteItem: vi.fn<ParcelDetailDeps["deleteItem"]>(async () => {
        throw new Error("не удалилось");
      }),
    });
    const { view, stop } = mount(deps);
    await view.refresh();

    view.openDelete(10);
    expect(view.screen.drawer.deleteTarget).toBe(10);
    await view.confirmDelete();
    expect(view.screen.drawer.deleteTarget).toBeNull();
    expect(view.screen.feedback.retry).toBeTypeOf("function");

    view.retryFeedback();

    expect(view.screen.drawer.deleteTarget).toBe(10);
    expect(view.screen.feedback.message).toBe("");
    stop();
  });

  it("owns parcel form saves, including the quiet refetch and success toast", async () => {
    const { view, deps, stop } = mount();
    await view.refresh();
    view.openEdit();

    const result = await view.saveParcel({
      name: "Новая посылка",
      comment: null,
      boxWeightG: 700,
      shippingCostBYN: 15,
    });

    expect(result).toEqual({ ok: true });
    expect(deps.updateParcel).toHaveBeenCalledWith(1, {
      name: "Новая посылка",
      comment: null,
      boxWeightG: 700,
      shippingCostBYN: 15,
    });
    expect(view.screen.drawer.editOpen).toBe(false);
    expect(deps.loadStatement).toHaveBeenCalledTimes(2);
    expect(deps.notify).toHaveBeenCalledWith("Посылка сохранена", "success");
    stop();
  });

  it("saves the inline note through the controller with a quiet refetch", async () => {
    const phasesAtLoad: string[] = [];
    let view!: ParcelDetailController;
    const deps = makeDeps();
    deps.loadStatement = vi.fn<ParcelDetailDeps["loadStatement"]>(async () => {
      phasesAtLoad.push(view.phase.value);
      return statement();
    });
    const mounted = mount(deps);
    view = mounted.view;

    await view.refresh();
    await expect(view.saveComment("  Заметка\nвторая строка  ")).resolves.toBe(true);

    expect(deps.updateParcel).toHaveBeenCalledWith(1, { comment: "Заметка\nвторая строка" });
    expect(deps.notify).toHaveBeenCalledWith("Заметка сохранена", "success");
    expect(deps.loadStatement).toHaveBeenCalledTimes(2);
    expect(phasesAtLoad).toEqual(["loading", "ready"]);
    expect(view.phase.value).toBe("ready");
    expect(view.screen.comment.error).toBe("");
    expect(view.screen.comment.value).toBe("Заметка\nвторая строка");
    mounted.stop();
  });

  it("keeps the draft and the inline error when the note write fails", async () => {
    const deps = makeDeps({
      updateParcel: vi.fn<ParcelDetailDeps["updateParcel"]>(async () => {
        throw new Error("сеть недоступна");
      }),
    });
    const { view, stop } = mount(deps);
    await view.refresh();

    await expect(view.saveComment("Черновик")).resolves.toBe(false);

    expect(view.screen.comment.error).toBe("Не удалось сохранить заметку. Попробуйте ещё раз.");
    expect(view.screen.comment.value).toBe("Черновик");
    expect(view.screen.comment.dirty).toBe(true);
    expect(deps.notify).not.toHaveBeenCalled();
    expect(deps.loadStatement).toHaveBeenCalledOnce();
    stop();
  });

  it("clears a saved note with whitespace through the same seam", async () => {
    const deps = makeDeps();
    deps.loadStatement = vi.fn<ParcelDetailDeps["loadStatement"]>(async () => {
      const current = statement();
      return { ...current, parcel: current.parcel.update({ comment: "Старая заметка" }) };
    });
    const { view, stop } = mount(deps);
    await view.refresh();
    expect(view.screen.comment.value).toBe("Старая заметка");

    await expect(view.saveComment("   ")).resolves.toBe(true);

    expect(deps.updateParcel).toHaveBeenCalledWith(1, { comment: null });
    stop();
  });

  it("does not write when the submitted note matches the saved one", async () => {
    const deps = makeDeps();
    deps.loadStatement = vi.fn<ParcelDetailDeps["loadStatement"]>(async () => {
      const current = statement();
      return { ...current, parcel: current.parcel.update({ comment: "Тот же текст" }) };
    });
    const { view, stop } = mount(deps);
    await view.refresh();

    await expect(view.saveComment(" Тот же текст ")).resolves.toBe(true);

    expect(deps.updateParcel).not.toHaveBeenCalled();
    expect(deps.loadStatement).toHaveBeenCalledOnce();
    stop();
  });

  it("returns a form failure without posting a toast or closing the drawer", async () => {
    const deps = makeDeps({
      updateParcel: vi.fn<ParcelDetailDeps["updateParcel"]>(async () => {
        throw new Error("сеть недоступна");
      }),
    });
    const { view, stop } = mount(deps);
    await view.refresh();
    view.openEdit();

    const result = await view.saveParcel({
      name: null,
      comment: null,
      boxWeightG: null,
      shippingCostBYN: null,
    });

    expect(result).toEqual({
      ok: false,
      message: "Не удалось сохранить посылку. Проверьте соединение и попробуйте ещё раз.",
    });
    expect(view.screen.drawer.editOpen).toBe(true);
    expect(deps.loadStatement).toHaveBeenCalledOnce();
    expect(deps.notify).not.toHaveBeenCalled();
    stop();
  });

  it("surfaces domain validation messages instead of connection copy", async () => {
    const deps = makeDeps({
      updateParcel: vi.fn<ParcelDetailDeps["updateParcel"]>(async () => {
        throw new ValidationError("Комментарий слишком длинный");
      }),
    });
    const { view, stop } = mount(deps);
    await view.refresh();
    view.openEdit();

    const result = await view.saveParcel({
      name: null,
      comment: "длинный",
      boxWeightG: null,
      shippingCostBYN: null,
    });
    expect(result).toEqual({ ok: false, message: "Комментарий слишком длинный" });

    await expect(view.saveComment("длинный")).resolves.toBe(false);
    expect(view.screen.comment.error).toBe("Комментарий слишком длинный");
    stop();
  });

  it("routes wizard drafts through the item write seam", async () => {
    const { view, deps, stop } = mount();
    await view.refresh();
    const fields = {
      name: "Товар",
      customerId: 2,
      priceCNY: 10,
      priceBYN: 2,
      quantity: 1,
      unit: "pcs" as const,
    };

    view.openWizard(null, "main");
    const created = await view.saveItem({ itemId: null, fields });
    expect(created).toEqual({ ok: true });
    expect(deps.createItems).toHaveBeenCalledWith(1, [fields]);

    view.openWizard(10, "main");
    const updated = await view.saveItem({
      itemId: 10,
      fields,
      trackNumbers: ["A10"],
      weightsG: [120],
      tracksCompleted: true,
    });
    expect(updated).toEqual({ ok: true });
    expect(deps.updateItem).toHaveBeenNthCalledWith(1, 10, {
      ...fields,
      trackNumbers: ["A10"],
      weightsG: [120],
    });
    expect(deps.updateItem).toHaveBeenNthCalledWith(2, 10, {
      tracksCompletedAt: expect.any(String),
    });
    expect(view.screen.drawer.wizardOpen).toBe(false);
    stop();
  });

  it("puts wizard options on the screen through the loader seam", async () => {
    const { view, deps, stop } = mount();
    await view.refresh();

    view.openWizard(10, "tracks");
    await vi.waitFor(() => expect(view.screen.drawer.wizardLoading).toBe(false));

    expect(deps.loadItem).toHaveBeenCalledWith(10);
    expect(deps.loadCustomers).toHaveBeenCalledOnce();
    expect(view.screen.drawer.wizardItem?.id).toBe(10);
    expect(view.screen.drawer.wizardCustomers.map((customer) => customer.id)).toEqual([1, 2]);
    stop();
  });

  it("derives move targets through the seam and closes when there are none", async () => {
    const { view, deps, stop } = mount();
    await view.refresh();

    view.openMove(10);
    await vi.waitFor(() => expect(view.screen.drawer.moveLoading).toBe(false));

    expect(deps.loadItem).toHaveBeenCalledWith(10);
    expect(view.screen.drawer.moveTargets.map((parcel) => parcel.id)).toEqual([2]);

    const emptyDeps = makeDeps({
      loadDraftParcels: vi.fn<ParcelDetailDeps["loadDraftParcels"]>(async () => []),
    });
    const other = mount(emptyDeps);
    await other.view.refresh();
    other.view.openMove(10);

    await vi.waitFor(() =>
      expect(other.deps.notify).toHaveBeenCalledWith(
        "Нет других черновиков для перемещения",
        "warn",
      ),
    );
    expect(other.view.screen.drawer.moveOpen).toBe(false);
    other.stop();
    stop();
  });

  it("keeps move feedback in the controller and toasts its message", async () => {
    const deps = makeDeps({
      moveItem: vi.fn<ParcelDetailDeps["moveItem"]>(async () => {
        throw new Error("нельзя переместить");
      }),
    });
    const { view, stop } = mount(deps);
    await view.refresh();
    view.openMove(10);

    const result = await view.moveItem(10, 2);

    expect(result).toEqual({ ok: false, message: "нельзя переместить" });
    expect(view.screen.drawer.moveOpen).toBe(true);
    expect(deps.notify).toHaveBeenCalledWith("нельзя переместить", "error");
    stop();
  });

  it("reads export status from the seam instead of owning phase copy", async () => {
    const deps = makeDeps();
    deps.exportView = vi.fn<ParcelDetailDeps["exportView"]>((parcelId) => ({
      busy: parcelId === 1,
      label: "Готовим Excel…",
      error: "",
    }));
    const { view, stop } = mount(deps);
    await view.refresh();

    expect(view.screen.export).toEqual({ busy: true, label: "Готовим Excel…", error: "" });
    expect(deps.exportView).toHaveBeenCalledWith(1);

    view.exportStatement();
    expect(deps.exportParcel).toHaveBeenCalledWith(view.screen.facts!.parcel);
    stop();
  });
});
