// @vitest-environment jsdom
import { createApp } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { PiniaColada } from "@pinia/colada";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel } from "@/features/parcels/kernel/domain/Parcel";
import { ParcelItem } from "@/features/parcels/kernel/domain/ParcelItem";
import type { StatementData } from "@/features/statements/domain/Statement";
import { buildCustomerStatement } from "@/features/statements/domain/Statement";
import type { PaymentWrites } from "@/features/payment/usePayment";
import type { CustomerDetailDeps } from "./CustomerDetailDeps";
import { useCustomerDetail, type CustomerDetailController } from "./useCustomerDetail";

const CREATED_AT = "2026-11-23T00:00:00.000Z";

function data(shippingCostBYN = 30): StatementData {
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
        shippingCostBYN,
        createdAt: CREATED_AT,
      }),
    ],
    items: [
      ParcelItem.fromPersistence({
        id: 10,
        parcelId: 1,
        name: "Товар Кати",
        priceCNY: 100,
        priceBYN: 100,
        quantity: 1,
        unit: "pcs",
        customerId: 2,
        trackNumbers: JSON.stringify(["A10"]),
        weightsG: JSON.stringify([100]),
        status: "received",
        createdAt: CREATED_AT,
      }),
    ],
    payments: [],
  };
}

function makeDeps(overrides: Partial<CustomerDetailDeps> = {}): CustomerDetailDeps {
  return {
    loadStatement: vi.fn<CustomerDetailDeps["loadStatement"]>(async (id) =>
      buildCustomerStatement(data(), id),
    ),
    payment: {
      writes: {
        setGoods: vi.fn<PaymentWrites["setGoods"]>(async () => []),
        setItem: vi.fn<PaymentWrites["setItem"]>(async () => undefined),
        setShipping: vi.fn<PaymentWrites["setShipping"]>(async () => undefined),
      },
      notify: vi.fn<CustomerDetailDeps["payment"]["notify"]>(),
    },
    navigateToPeople: vi.fn<CustomerDetailDeps["navigateToPeople"]>(),
    ...overrides,
  };
}

function mount(customerId = 2, deps = makeDeps()) {
  const app = createApp({
    setup() {
      return { view: useCustomerDetail(customerId, deps) };
    },
    render: () => null,
  });
  const pinia = createPinia();
  app.use(pinia);
  app.use(PiniaColada);
  setActivePinia(pinia);
  const container = document.createElement("div");
  const vm = app.mount(container) as unknown as { view: CustomerDetailController };
  return { view: vm.view, deps, stop: () => app.unmount() };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useCustomerDetail", () => {
  it("builds the whole screen from one statement load", async () => {
    const { view, stop } = mount();
    await view.refresh();

    expect(view.screen.facts?.label).toBe("Катя");
    expect(view.screen.facts?.itemsCount).toBe(1);
    expect(view.screen.facts?.parcelsCount).toBe(1);
    expect(view.screen.facts?.entries[0]?.payment).toMatchObject({
      goodsPaid: false,
      canToggleGoods: true,
      hasDelivery: true,
    });
    expect(view.screen.facts?.entries[0]?.items[0]?.deliveryShare).toBeGreaterThan(0);
    stop();
  });

  it("writes goods through a quiet refetch and reports success", async () => {
    const phasesAtLoad: string[] = [];
    let view!: CustomerDetailController;
    const deps = makeDeps();
    deps.loadStatement = vi.fn<CustomerDetailDeps["loadStatement"]>(async (id) => {
      phasesAtLoad.push(view.phase.value);
      return buildCustomerStatement(data(), id);
    });
    const mounted = mount(2, deps);
    view = mounted.view;
    await view.refresh();
    await expect(view.toggleGoods(1, true)).resolves.toBe(true);

    expect(deps.payment.writes.setGoods).toHaveBeenCalledWith(1, 2, [10], true);
    expect(deps.payment.notify).toHaveBeenCalledWith("Товары оплачены", "success");
    expect(deps.loadStatement).toHaveBeenCalledTimes(2);
    expect(phasesAtLoad).toEqual(["loading", "ready"]);
    expect(view.phase.value).toBe("ready");
    mounted.stop();
  });

  it("returns a failure outcome and keeps the inline retry", async () => {
    const deps = makeDeps();
    deps.payment.writes.setGoods = vi.fn<PaymentWrites["setGoods"]>(async () => {
      throw new Error("сеть недоступна");
    });
    const { view, stop } = mount(2, deps);
    await view.refresh();

    await expect(view.toggleGoods(1, true)).resolves.toBe(false);

    expect(view.screen.feedback.message).toBe("Не удалось изменить оплату товаров");
    expect(view.screen.feedback.retry).toBeTypeOf("function");
    expect(deps.payment.notify).not.toHaveBeenCalled();
    stop();
  });

  it("ignores a shipping toggle when the delivery price is unknown", async () => {
    const deps = makeDeps();
    deps.loadStatement = vi.fn<CustomerDetailDeps["loadStatement"]>(async (id) =>
      buildCustomerStatement(data(0), id),
    );
    const { view, stop } = mount(2, deps);
    await view.refresh();

    await expect(view.toggleShipping(1, true)).resolves.toBe(false);

    expect(deps.payment.writes.setShipping).not.toHaveBeenCalled();
    stop();
  });

  it("reports item payment failures through the controller outcome", async () => {
    const deps = makeDeps();
    deps.payment.writes.setItem = vi.fn<PaymentWrites["setItem"]>(async () => {
      throw new Error("сеть недоступна");
    });
    const { view, stop } = mount(2, deps);
    await view.refresh();

    await expect(view.toggleItemPayment(1, 10, true)).resolves.toBe(false);

    expect(deps.payment.writes.setItem).toHaveBeenCalledWith(1, 10, 2, true);
    expect(view.screen.feedback.message).toBe("Не удалось изменить оплату товара");
    stop();
  });

  it("retries a failed action from the inline button", async () => {
    const deps = makeDeps();
    deps.payment.writes.setShipping = vi.fn<PaymentWrites["setShipping"]>(async () => {
      throw new Error("сеть недоступна");
    });
    const { view, stop } = mount(2, deps);
    await view.refresh();
    await view.toggleShipping(1, true);

    view.retryFeedback();

    expect(view.screen.feedback).toEqual({ message: "", retry: null });
    expect(deps.loadStatement).toHaveBeenCalledTimes(2);
    stop();
  });

  it("navigates away without loading when the route id is invalid", async () => {
    const { view, deps, stop } = mount(0);
    await view.refresh();

    expect(deps.navigateToPeople).toHaveBeenCalledOnce();
    expect(deps.loadStatement).not.toHaveBeenCalled();
    stop();
  });
});
