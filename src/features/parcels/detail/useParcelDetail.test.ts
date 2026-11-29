import { effectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import type { StatementData } from "@/features/statements/domain/Statement";
import { buildParcelStatement } from "@/features/statements/domain/Statement";
import type { ParcelStatement } from "@/features/statements/service";
import { Payment } from "@/features/parcels/kernel/domain/Payment";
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
      Customer.fromPersistence({ id: 1, name: "Я", isSelf: true }),
      Customer.fromPersistence({ id: 2, name: "Катя", isSelf: false }),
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

function payment(): Payment {
  return Payment.create({ parcelId: 1, customerId: 2, itemId: 11, type: "item", paid: true });
}

function makeDeps(overrides: Partial<ParcelDetailDeps> = {}): ParcelDetailDeps {
  return {
    loadStatement: vi.fn<ParcelDetailDeps["loadStatement"]>(async () => statement()),
    receiveParcel: vi.fn<ParcelDetailDeps["receiveParcel"]>(async () => statement().parcel),
    markAsDoneParcel: vi.fn<ParcelDetailDeps["markAsDoneParcel"]>(async () => statement().parcel),
    updateItem: vi.fn<ParcelDetailDeps["updateItem"]>(async (_id, input) =>
      statement().items[0]!.update(input),
    ),
    deleteItem: vi.fn<ParcelDetailDeps["deleteItem"]>(async () => undefined),
    setParcelPayment: vi.fn<ParcelDetailDeps["setParcelPayment"]>(async () => []),
    toggleShippingPayment: vi.fn<ParcelDetailDeps["toggleShippingPayment"]>(async () => payment()),
    toggleItemPayment: vi.fn<ParcelDetailDeps["toggleItemPayment"]>(async () => payment()),
    exportState: { parcelId: null, phase: "idle", error: "" },
    exportParcel: vi.fn<ParcelDetailDeps["exportParcel"]>(),
    openReceiveFlow: vi.fn<ParcelDetailDeps["openReceiveFlow"]>(),
    notify: vi.fn<ParcelDetailDeps["notify"]>(),
    navigateToParcels: vi.fn<ParcelDetailDeps["navigateToParcels"]>(),
    setCurrentParcel: vi.fn<ParcelDetailDeps["setCurrentParcel"]>(),
    ...overrides,
  };
}

function mount(deps = makeDeps()) {
  const scope = effectScope();
  const view = scope.run(() => useParcelDetail(1, deps))!;
  return { view, deps, stop: () => scope.stop() };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useParcelDetail", () => {
  it("writes through a quiet refetch instead of swapping in the skeleton", async () => {
    const phasesAtLoad: string[] = [];
    let view!: ParcelDetailController;
    const deps = makeDeps();
    deps.loadStatement = vi.fn<ParcelDetailDeps["loadStatement"]>(async () => {
      phasesAtLoad.push(view.phase.value);
      return statement();
    });
    const scope = effectScope();
    view = scope.run(() => useParcelDetail(1, deps))!;

    await view.actions.refresh();
    await view.actions.toggleTracksComplete(11);

    expect(deps.updateItem).toHaveBeenCalledWith(11, {
      tracksCompletedAt: expect.any(String),
    });
    expect(deps.loadStatement).toHaveBeenCalledTimes(2);
    expect(phasesAtLoad).toEqual(["loading", "ready"]);
    expect(view.phase.value).toBe("ready");
    expect(deps.notify).toHaveBeenCalledWith("Товар Кати · треки заполнены", "success");
    scope.stop();
  });

  it("rolls a failed payment preview back and keeps the message inline", async () => {
    const deps = makeDeps({
      setParcelPayment: vi.fn<ParcelDetailDeps["setParcelPayment"]>(async () => {
        throw new Error("сеть недоступна");
      }),
    });
    const { view, stop } = mount(deps);
    await view.actions.refresh();
    const paidBefore = view.facts.value!.settlement.paidItems.has(11);

    await view.actions.toggleGoods(2, true);

    expect(deps.setParcelPayment).toHaveBeenCalledWith(1, 2, [11], true, false);
    expect(view.feedback.value.message).toBe("Не удалось изменить оплату");
    expect(view.facts.value!.settlement.paidItems.has(11)).toBe(paidBefore);
    expect(deps.notify).not.toHaveBeenCalled();
    stop();
  });

  it("blocks finish before calling the write command when weights are missing", async () => {
    const deps = makeDeps();
    deps.loadStatement = vi.fn<ParcelDetailDeps["loadStatement"]>(async () => statement("[]"));
    const { view, stop } = mount(deps);
    await view.actions.refresh();

    expect(view.facts.value?.finishHint).toBe("Взвесьте все треки или отметьте товар потерянным");
    await view.actions.markDone();

    expect(deps.markAsDoneParcel).not.toHaveBeenCalled();
    expect(view.feedback.value.message).toContain("Нельзя завершить");
    expect(view.feedback.value.message).toContain("Товар Кати");
    stop();
  });

  it("reopens the delete drawer when the inline retry is used", async () => {
    const deps = makeDeps({
      deleteItem: vi.fn<ParcelDetailDeps["deleteItem"]>(async () => {
        throw new Error("не удалилось");
      }),
    });
    const { view, stop } = mount(deps);
    await view.actions.refresh();

    view.actions.openDelete(10);
    expect(view.ui.deleteTarget).toBe(10);
    await view.actions.confirmDelete();
    expect(view.ui.deleteTarget).toBeNull();
    expect(view.feedback.value.retry).toBeTypeOf("function");

    view.actions.retryFeedback();

    expect(view.ui.deleteTarget).toBe(10);
    expect(view.feedback.value.message).toBe("");
    stop();
  });
});
