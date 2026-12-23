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
const customers = [Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false })];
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
  const notify = vi.fn<(message: string, type: string) => void>(() => {});
  const store: ReceivingStore = {
    async load() {
      return { parcel, items: current, customers };
    },
    saveWeights,
    markLost,
    restoreItem,
  };
  return { store, saveWeights, markLost, restoreItem, notify };
}

function deps(
  f: ReturnType<typeof fixture>,
  scanner: ScriptedScanner,
  video: () => HTMLVideoElement | null = () => null,
): ReceivingFlowDeps {
  return {
    store: f.store,
    scanner,
    notify: f.notify,
    video,
    onScan: vi.fn<() => void>(() => {}),
    onWeightFocus: vi.fn<() => void>(() => {}),
    onErrorFocus: vi.fn<() => void>(() => {}),
  };
}

function scanned(
  f: ReturnType<typeof fixture>,
  scanner: ScriptedScanner,
): ReturnType<typeof useReceivingFlow> {
  return useReceivingFlow(
    1,
    deps(f, scanner, () => ({ videoWidth: 640 }) as HTMLVideoElement),
  );
}

describe("receiving flow", () => {
  it("starts on scanning and exposes unprocessed tracks as combobox options", async () => {
    const f = fixture([item(20, ["TRACK-1", "TRACK-2"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    expect(flow.state.value.step).toBe("scanning");
    expect(flow.screen.value.trackOptions.map((option) => option.track)).toEqual([
      "TRACK-1",
      "TRACK-2",
    ]);
    expect(flow.screen.value.trackOptions[0]).toMatchObject({
      key: "20:0",
      title: "Товар 20",
      detail: "Катя · трек 1/2",
    });
  });

  it("saves a weight immediately and splits it across every matching unit", async () => {
    const f = fixture([item(20, ["TRACK-1"]), item(21, ["track 1"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    await flow.weight("20:0", 101);

    expect(f.saveWeights.mock.calls).toEqual([
      [20, [51]],
      [21, [50]],
    ]);
    expect(flow.state.value.step).toBe("scanning");
    expect(flow.screen.value.progressText).toContain("2 / 2 трека · 101 г");
    expect(f.notify).toHaveBeenCalledOnce();
  });

  it("saves affected items in parallel and notifies only after all of them settle", async () => {
    const f = fixture([item(20, ["SAME"]), item(21, ["SAME"])]);
    const pending: (() => void)[] = [];
    const saveWeights = vi.fn<(itemId: number, weightsG: number[]) => Promise<ParcelItem>>(
      (itemId, weightsG) =>
        new Promise((resolve) => {
          pending.push(() =>
            resolve(
              ParcelItem.fromPersistence({
                ...item(itemId, ["SAME"]).toPersistence(),
                id: itemId,
                weightsG: JSON.stringify(weightsG),
              }),
            ),
          );
        }),
    );
    const flow = useReceivingFlow(1, {
      ...deps(f, new ScriptedScanner()),
      store: { ...f.store, saveWeights },
    });
    await flow.ready;

    const saving = flow.weight("20:0", 100);
    await Promise.resolve();
    expect(saveWeights).toHaveBeenCalledTimes(2);
    expect(f.notify).not.toHaveBeenCalled();

    for (const settle of pending) settle();
    await saving;

    expect(f.notify).toHaveBeenCalledOnce();
    expect(flow.state.value.step).toBe("scanning");
  });

  it("saves a 0 g skip immediately and walks to the next sibling", async () => {
    const f = fixture([item(20, ["TRACK-1", "TRACK-2"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    await flow.weight("20:0", 0);

    expect(f.saveWeights).toHaveBeenCalledWith(20, [0, 0]);
    expect(flow.state.value.step).toBe("ticket");
    expect(flow.state.value.activeKey).toBe("20:1");
  });

  it("drives scanning through the scanner seam and returns to scanning after a save", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const scanner = new ScriptedScanner();
    const flow = scanned(f, scanner);
    await flow.ready;

    flow.startScanning();
    scanner.emit("track-1");
    expect(flow.state.value.step).toBe("ticket");
    expect(flow.state.value.activeKey).toBe("20:0");

    await flow.weight("20:0", 120);
    expect(f.saveWeights).toHaveBeenCalledWith(20, [120]);
    expect(scanner.stops).toBeGreaterThan(0);
    expect(flow.state.value.step).toBe("scanning");
  });

  it("stops the camera when the last track is saved", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const scanner = new ScriptedScanner();
    const flow = scanned(f, scanner);
    await flow.ready;

    flow.startScanning();
    scanner.emit("TRACK-1");
    await flow.weight("20:0", 120);

    expect(flow.facts.value.remaining).toBe(0);
    expect(flow.cameraOn.value).toBe(false);
    expect(scanner.stops).toBeGreaterThan(0);
  });

  it("marks an item lost and restores it when cleared", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    await flow.setLost(20, true);
    expect(f.markLost).toHaveBeenCalledWith(20);
    expect(flow.state.value.lost.has(20)).toBe(true);
    expect(flow.state.value.step).toBe("scanning");

    await flow.setLost(20, false);
    expect(f.restoreItem).toHaveBeenCalledWith(20);
    expect(flow.state.value.lost.has(20)).toBe(false);
  });

  it("returns every item id sharing the normalized track", async () => {
    const f = fixture([item(20, ["DUP-1"]), item(21, ["dup 1"]), item(22, ["OTHER"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    expect(flow.affectedItemIds("20:0")).toEqual([20, 21]);
    expect(flow.affectedItemIds("22:0")).toEqual([22]);
    expect(flow.affectedItemIds("missing")).toEqual([]);
  });

  it("surfaces the real camera failure reason instead of a generic message", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const flow = useReceivingFlow(
      1,
      deps(f, new FailingScanner(), () => ({ videoWidth: 640 }) as HTMLVideoElement),
    );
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
      const flow = useReceivingFlow(
        1,
        deps(f, new ScriptedScanner(), () => ({ videoWidth: 0 }) as HTMLVideoElement),
      );
      await flow.ready;

      flow.startScanning();
      await vi.advanceTimersByTimeAsync(2500);

      expect(flow.error.value?.message).toContain("кадры не приходят");
      expect(flow.cameraWanted.value).toBe(false);
      expect(flow.cameraOn.value).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("suggests a closer scan when frames arrive but no code decodes", async () => {
    vi.useFakeTimers();
    try {
      const f = fixture([item(20, ["TRACK-1"])]);
      const flow = useReceivingFlow(
        1,
        deps(f, new ScriptedScanner(), () => ({ videoWidth: 640 }) as HTMLVideoElement),
      );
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
    const flowDeps = deps(f, scanner, () => ({ videoWidth: 640 }) as HTMLVideoElement);
    const onWeightFocus = vi.mocked(flowDeps.onWeightFocus);
    const flow = useReceivingFlow(1, flowDeps);
    await flow.ready;

    flow.startScanning();
    scanner.emit("track-1");
    expect(onWeightFocus).toHaveBeenCalledTimes(1);

    flow.back();
    scanner.emit("track-1");
    expect(onWeightFocus).toHaveBeenCalledTimes(2);
  });

  it("shows unknown and duplicate codes without touching any item", async () => {
    const f = fixture([item(20, ["SAME"]), item(21, ["SAME"])]);
    const scanner = new ScriptedScanner();
    const flow = scanned(f, scanner);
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

  it("uses the torch only when the camera advertises it and clears it on stop", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const scanner = new ScriptedScanner();
    scanner.torchSupported = true;
    const flow = scanned(f, scanner);
    await flow.ready;

    flow.startScanning();
    await vi.waitFor(() => expect(flow.torchAvailable.value).toBe(true));

    await flow.toggleTorch();
    expect(scanner.torchOn).toBe(true);
    expect(flow.torchOn.value).toBe(true);

    await flow.toggleTorch();
    expect(scanner.torchOn).toBe(false);
    expect(flow.torchOn.value).toBe(false);

    flow.toggleCamera();
    expect(flow.torchAvailable.value).toBe(false);
  });

  it("derives ticket siblings, choices and progress as screen facts", async () => {
    const f = fixture([item(20, ["TRACK-1", "TRACK-2"]), item(21, ["DUP"]), item(22, ["DUP"])]);
    const scanner = new ScriptedScanner();
    const flow = scanned(f, scanner);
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
