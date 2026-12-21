import { effectScope } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePayment, type PaymentWrites, type UsePaymentOptions } from "./usePayment";

function writes(overrides: Partial<PaymentWrites> = {}): PaymentWrites {
  return {
    setGoods: vi.fn<PaymentWrites["setGoods"]>(async () => undefined),
    setItem: vi.fn<PaymentWrites["setItem"]>(async () => undefined),
    setShipping: vi.fn<PaymentWrites["setShipping"]>(async () => undefined),
    ...overrides,
  };
}

function harness(overrides: Partial<Parameters<typeof usePayment>[0]> = {}) {
  const scope = effectScope();
  const calls = {
    notify: vi.fn<UsePaymentOptions["notify"]>(),
    fail: vi.fn<UsePaymentOptions["fail"]>(),
    clearFeedback: vi.fn<UsePaymentOptions["clearFeedback"]>(),
    refresh: vi.fn<UsePaymentOptions["refresh"]>(async () => undefined),
    reload: vi.fn<UsePaymentOptions["reload"]>(),
  };
  const flow = scope.run(() =>
    usePayment({
      writes: writes(),
      ...calls,
      copy: {
        goodsError: "не удалось",
        itemError: "не удалось",
        shippingError: "не удалось",
        goodsSuccess: (paid) => (paid ? "оплачено" : "снято"),
      },
      ...overrides,
    }),
  )!;
  return { flow, calls, stop: () => scope.stop() };
}

afterEach(() => vi.restoreAllMocks());

describe("usePayment", () => {
  it("writes, refetches quietly and reports success through one seam", async () => {
    const { flow, calls, stop } = harness();
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(flow.setGoods(1, 2, [10, 11], true)).resolves.toBe(true);

    expect(calls.refresh).toHaveBeenCalledOnce();
    expect(calls.clearFeedback).toHaveBeenCalledOnce();
    expect(calls.notify).toHaveBeenCalledWith("оплачено", "success");
    expect(calls.fail).not.toHaveBeenCalled();
    stop();
  });

  it("reports failure inline without refetching notifying", async () => {
    const failing = writes({
      setGoods: vi.fn<PaymentWrites["setGoods"]>(async () => {
        throw new Error("сеть");
      }),
    });
    const { flow, calls, stop } = harness({ writes: failing });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(flow.setGoods(1, 2, [10], true)).resolves.toBe(false);

    expect(calls.fail).toHaveBeenCalledWith("не удалось", calls.reload);
    expect(calls.refresh).not.toHaveBeenCalled();
    expect(calls.notify).not.toHaveBeenCalled();
    stop();
  });

  it("holds the optimistic overlay until the write settles", async () => {
    let release!: () => void;
    const pending = writes({
      setGoods: vi.fn<PaymentWrites["setGoods"]>(
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          }),
      ),
    });
    const { flow, stop } = harness({
      writes: pending,
      snapshot: () => ({
        paymentState: { itemPaid: new Map([[10, false]]), shippingPaid: new Map() },
        autoPaidCustomerId: 1,
      }),
    });

    const running = flow.setGoods(1, 2, [10], true);
    expect(flow.pendingPayment.value?.itemPaid.get(10)).toBe(true);
    release();
    await running;
    expect(flow.pendingPayment.value).toBeNull();
    stop();
  });
});
