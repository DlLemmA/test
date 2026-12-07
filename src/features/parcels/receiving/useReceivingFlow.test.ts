// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import { ScriptedScanner } from "./adapters/scanner";
import { useReceivingFlow, type ReceivingFlowDeps, type ReceivingStore } from "./useReceivingFlow";

class FailingScanner extends ScriptedScanner {
  override async start(): Promise<void> {
    const error = new Error("denied");
    error.name = "NotAllowedError";
    throw error;
  }
}

const CREATED_AT = "2026-01-01T00:00:00.000Z";
const customers = [Customer.fromPersistence({ id: 2, name: "Катя", isSelf: false })];
const parcel = Parcel.fromPersistence({
  id: 1,
  status: "received",
  createdAt: CREATED_AT,
  boxWeightG: 600,
  shippingCostBYN: 12,
});

function item(id: number, tracks: string[]): ParcelItem {
  return ParcelItem.fromPersistence({
    id,
    parcelId: 1,
    name: `Товар ${id}`,
    priceCNY: 10,
    priceBYN: 1.3,
    quantity: 1,
    unit: "pcs",
    customerId: 2,
    trackNumbers: JSON.stringify(tracks),
    weightsG: "[]",
    status: "ordered",
    createdAt: CREATED_AT,
  });
}

function fixture(items: ParcelItem[]) {
  let current = items;
  const saveWeights = vi.fn<(itemId: number, weightsG: number[]) => Promise<ParcelItem>>(
    async (itemId, weightsG) => {
      current = current.map((entry) => (entry.id === itemId ? entry.update({ weightsG }) : entry));
      return current.find((entry) => entry.id === itemId)!;
    },
  );
  const markLost = vi.fn<(itemId: number) => Promise<ParcelItem>>(async (itemId) => {
    current = current.map((entry) =>
      entry.id === itemId ? entry.update({ status: "lost" }) : entry,
    );
    return current.find((entry) => entry.id === itemId)!;
  });
  const restoreItem = vi.fn<(itemId: number) => Promise<ParcelItem>>(async (itemId) => {
    current = current.map((entry) =>
      entry.id === itemId ? entry.update({ status: "received" }) : entry,
    );
    return current.find((entry) => entry.id === itemId)!;
  });
  const finishItem = vi.fn<(itemId: number) => Promise<ParcelItem>>(async (itemId) => {
    current = current.map((entry) =>
      entry.id === itemId ? entry.update({ status: "received" }) : entry,
    );
    return current.find((entry) => entry.id === itemId)!;
  });
  const store: ReceivingStore = {
    async load() {
      return { parcel, items: current, customers };
    },
    saveWeights,
    markLost,
    restoreItem,
    finishItem,
  };
  return {
    store,
    saveWeights,
    markLost,
    restoreItem,
    finishItem,
    onComplete: vi.fn<() => void>(() => {}),
  };
}

function deps(f: ReturnType<typeof fixture>, scanner: ScriptedScanner): ReceivingFlowDeps {
  return {
    store: f.store,
    scanner,
    notify: vi.fn<() => void>(() => {}),
    video: () => ({}) as HTMLVideoElement,
    onScan: vi.fn<() => void>(() => {}),
    onFocus: vi.fn<() => void>(() => {}),
    onComplete: f.onComplete,
  };
}

describe("receiving flow", () => {
  it("runs the manual list from weight entry to item commit", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    expect(flow.state.value.step).toBe("start");
    flow.startManual();
    expect(flow.state.value.step).toBe("manual");

    await flow.manualWeights([{ key: "20:0", grams: 150 }]);
    expect(f.saveWeights).toHaveBeenCalledWith(20, [150]);
    expect(flow.state.value.step).toBe("finish");

    await flow.confirm();
    expect(f.finishItem).toHaveBeenCalledWith(20);
    expect(f.onComplete).toHaveBeenCalledOnce();
  });

  it("marks an item lost and restores it when cleared", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    flow.startManual();
    await flow.setLost(20, true);
    expect(f.markLost).toHaveBeenCalledWith(20);
    expect(flow.state.value.lost.has(20)).toBe(true);

    await flow.setLost(20, false);
    expect(f.restoreItem).toHaveBeenCalledWith(20);
    expect(flow.state.value.lost.has(20)).toBe(false);
  });

  it("drives scanning through the scanner seam and saves a decode immediately", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const scanner = new ScriptedScanner();
    const flow = useReceivingFlow(1, deps(f, scanner));
    await flow.ready;

    flow.startScanning();
    expect(scanner.starts).toBe(1);
    scanner.emit("track-1");
    expect(flow.state.value.step).toBe("ticket");
    expect(flow.state.value.activeKey).toBe("20:0");

    await flow.weight("20:0", 120);
    expect(f.saveWeights).toHaveBeenCalledWith(20, [120]);
    expect(scanner.stops).toBeGreaterThan(0);
    expect(flow.state.value.step).toBe("finish");
  });

  it("surfaces the real camera failure reason instead of a generic message", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const flow = useReceivingFlow(1, deps(f, new FailingScanner()));
    await flow.ready;

    flow.startScanning();
    await vi.waitFor(() => {
      expect(flow.error.value?.message).toContain("запрещён");
    });
    expect(flow.hint.value).toBe("Камера недоступна");
    expect(flow.cameraWanted.value).toBe(false);
    expect(flow.cameraOn.value).toBe(false);
  });

  it("warns when the camera started but never paints frames", async () => {
    vi.useFakeTimers();
    try {
      const f = fixture([item(20, ["TRACK-1"])]);
      const flowDeps: ReceivingFlowDeps = {
        ...deps(f, new ScriptedScanner()),
        video: () => ({ videoWidth: 0 }) as HTMLVideoElement,
      };
      const flow = useReceivingFlow(1, flowDeps);
      await flow.ready;

      flow.startScanning();
      await vi.advanceTimersByTimeAsync(2500);

      expect(flow.error.value?.message).toContain("кадры не приходят");
      expect(flow.cameraWanted.value).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("suggests a closer scan when frames arrive but no code decodes", async () => {
    vi.useFakeTimers();
    try {
      const f = fixture([item(20, ["TRACK-1"])]);
      const flowDeps: ReceivingFlowDeps = {
        ...deps(f, new ScriptedScanner()),
        video: () => ({ videoWidth: 640 }) as HTMLVideoElement,
      };
      const flow = useReceivingFlow(1, flowDeps);
      await flow.ready;

      flow.startScanning();
      await vi.advanceTimersByTimeAsync(12_000);

      expect(flow.hint.value).toContain("Не вижу штрихкод");
    } finally {
      vi.useRealTimers();
    }
  });

  it("focuses the weight field again when the same track is rescanned", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const scanner = new ScriptedScanner();
    const flowDeps = deps(f, scanner);
    const onFocus = vi.mocked(flowDeps.onFocus);
    const flow = useReceivingFlow(1, flowDeps);
    await flow.ready;

    flow.startScanning();
    scanner.emit("track-1");
    expect(onFocus).toHaveBeenCalledWith("weight");

    flow.back();
    scanner.emit("track-1");
    expect(onFocus.mock.calls.filter(([target]) => target === "weight")).toHaveLength(2);
  });

  it("shows unknown and duplicate codes without touching any item", async () => {
    const f = fixture([item(20, ["SAME"]), item(21, ["SAME"])]);
    const scanner = new ScriptedScanner();
    const flow = useReceivingFlow(1, deps(f, scanner));
    await flow.ready;

    flow.startScanning();
    scanner.emit("MISSING");
    expect(flow.state.value.step).toBe("unknown");

    flow.back();
    scanner.emit("same");
    expect(flow.state.value.step).toBe("choose");
    expect(flow.state.value.choices).toEqual(["20:0", "21:0"]);

    flow.choose("21:0");
    expect(flow.state.value.step).toBe("ticket");
    expect(flow.state.value.activeKey).toBe("21:0");
    expect(f.saveWeights).not.toHaveBeenCalled();
  });

  it("parses a raw ticket weight behind the flow interface", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const scanner = new ScriptedScanner();
    const flow = useReceivingFlow(1, deps(f, scanner));
    await flow.ready;

    flow.startScanning();
    scanner.emit("track-1");

    await flow.submitTicketWeight(" -1 ");
    expect(flow.screen.value.ticketWeightTouched).toBe(true);
    expect(flow.screen.value.ticketWeightError).toBe(true);
    expect(f.saveWeights).not.toHaveBeenCalled();

    await flow.submitTicketWeight(" 150 ");
    expect(flow.screen.value.ticketWeightError).toBe(false);
    expect(f.saveWeights).toHaveBeenCalledWith(20, [150]);

    flow.clearTicketWeightError();
    expect(flow.screen.value.ticketWeightTouched).toBe(false);
  });

  it("parses raw manual weights and keeps the manual screen in the flow", async () => {
    const f = fixture([item(20, ["DONE-1"]), item(21, ["OPEN-1"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;
    flow.startManual();

    expect(flow.screen.value.manualItems.map((row) => row.id)).toEqual([20, 21]);
    expect(flow.screen.value.manualItems[0]?.units[0]).toMatchObject({
      key: "20:0",
      fieldId: "mw_20_0",
      value: "",
    });

    await flow.submitManualWeights([
      { key: "20:0", raw: "150" },
      { key: "21:0", raw: "x" },
    ]);
    expect(flow.screen.value.manualError).toBe("Проверьте выделенные веса — число от 0 граммов.");
    expect(flow.screen.value.manualWeightTouched.has("21:0")).toBe(true);
    expect(flow.screen.value.manualWeightInvalid.has("21:0")).toBe(true);
    expect(f.saveWeights).not.toHaveBeenCalled();

    flow.clearManualWeightError("21:0");
    await flow.submitManualWeights([{ key: "20:0", raw: "150" }]);
    expect(f.saveWeights).toHaveBeenCalledWith(20, [150]);

    flow.search.value = "open";
    expect(flow.screen.value.manualItems.map((row) => row.hidden)).toEqual([false, true]);
  });

  it("derives ticket siblings, choices and progress as screen facts", async () => {
    const f = fixture([item(20, ["TRACK-1", "TRACK-2"]), item(21, ["DUP"]), item(22, ["DUP"])]);
    const scanner = new ScriptedScanner();
    const flow = useReceivingFlow(1, deps(f, scanner));
    await flow.ready;

    flow.startScanning();
    scanner.emit("track-2");
    expect(flow.screen.value.activeItem?.id).toBe(20);
    expect(flow.screen.value.activeCustomer).toBe("Катя");
    expect(flow.screen.value.siblings.map((sibling) => sibling.key)).toEqual(["20:0", "20:1"]);
    expect(flow.screen.value.hasSibling).toBe(true);
    expect(flow.screen.value.progressWidth).toBe("0%");
    expect(flow.screen.value.progressText).toBe("0 / 4 трека · 0 г");

    flow.back();
    scanner.emit("dup");
    expect(flow.screen.value.choices).toEqual([
      { key: "21:0", name: "Товар 21", detail: "Катя · 1/1" },
      { key: "22:0", name: "Товар 22", detail: "Катя · 1/1" },
    ]);
  });
});
