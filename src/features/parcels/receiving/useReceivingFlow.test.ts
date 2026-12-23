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
  const saveLostTracks = vi.fn<(itemId: number, lostTracks: boolean[]) => Promise<ParcelItem>>(
    async (itemId, lostTracks) => {
      current = current.map((entry) =>
        entry.id === itemId ? entry.update({ lostTracks }) : entry,
      );
      return current.find((entry) => entry.id === itemId)!;
    },
  );
  const notify = vi.fn<(message: string, type: string) => void>(() => {});
  const store: ReceivingStore = {
    async load() {
      return { parcel, items: current, customers };
    },
    saveWeights,
    saveLostTracks,
  };
  return { store, saveWeights, saveLostTracks, notify };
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
      key: "TRACK1",
      title: "Товар 20",
      detail: "Катя",
    });
  });

  it("saves a weight immediately and splits it across every matching item", async () => {
    const f = fixture([item(20, ["TRACK-1"]), item(21, ["track 1"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    await flow.weight("TRACK1", 101);

    expect(f.saveWeights.mock.calls).toEqual([
      [20, [51]],
      [21, [50]],
    ]);
    expect(flow.state.value.step).toBe("scanning");
    expect(flow.screen.value.progressText).toContain("1 / 1 трек · 101 г");
    expect(f.notify).toHaveBeenCalledOnce();
  });

  it("saves custom per-item shares for a shared track", async () => {
    const f = fixture([item(20, ["SAME"]), item(21, ["SAME"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    await flow.weightShares("SAME", [
      { key: "20:0", grams: 120 },
      { key: "21:0", grams: 180 },
    ]);

    expect(f.saveWeights.mock.calls).toEqual([
      [20, [120]],
      [21, [180]],
    ]);
    expect(flow.facts.value.totalWeightG).toBe(300);
    expect(flow.state.value.step).toBe("scanning");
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

    const saving = flow.weight("SAME", 100);
    await Promise.resolve();
    expect(saveWeights).toHaveBeenCalledTimes(2);
    expect(f.notify).not.toHaveBeenCalled();

    for (const settle of pending) settle();
    await saving;

    expect(f.notify).toHaveBeenCalledOnce();
    expect(flow.state.value.step).toBe("scanning");
  });

  it("saves a 0 g skip immediately and returns to scanning", async () => {
    const f = fixture([item(20, ["TRACK-1", "TRACK-2"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    await flow.weight("TRACK1", 0);

    expect(f.saveWeights).toHaveBeenCalledWith(20, [0, 0]);
    expect(flow.state.value.step).toBe("scanning");
    expect(flow.state.value.activeNorm).toBeNull();
    expect(flow.facts.value).toMatchObject({ tracks: 2, processed: 1, remaining: 1 });
  });

  it("drives scanning through the scanner seam and returns to scanning after a save", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const scanner = new ScriptedScanner();
    const flow = scanned(f, scanner);
    await flow.ready;

    flow.startScanning();
    scanner.emit("track-1");
    expect(flow.state.value.step).toBe("ticket");
    expect(flow.state.value.activeNorm).toBe("TRACK1");

    await flow.weight("TRACK1", 120);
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
    await flow.weight("TRACK1", 120);

    expect(flow.facts.value.remaining).toBe(0);
    expect(flow.cameraOn.value).toBe(false);
    expect(scanner.stops).toBeGreaterThan(0);
  });

  it("marks a track lost and restores it when cleared", async () => {
    const f = fixture([item(20, ["TRACK-1"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    await flow.setLost("TRACK1", true);
    expect(f.saveLostTracks).toHaveBeenCalledWith(20, [true]);
    expect(flow.state.value.lost.has("20:0")).toBe(true);
    expect(flow.state.value.step).toBe("scanning");

    await flow.setLost("TRACK1", false);
    expect(f.saveLostTracks).toHaveBeenCalledWith(20, [false]);
    expect(flow.state.value.lost.has("20:0")).toBe(false);
  });

  it("marks every item sharing a track lost with one checkbox", async () => {
    const f = fixture([item(20, ["SAME"]), item(21, ["SAME"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    expect(flow.screen.value.lostTracks).toEqual([
      {
        norm: "SAME",
        track: "SAME",
        title: "Товар 20, Товар 21",
        detail: "Катя",
        lost: false,
      },
    ]);

    await flow.setLost("SAME", true);
    expect(f.saveLostTracks.mock.calls).toEqual([
      [20, [true]],
      [21, [true]],
    ]);
    expect(flow.screen.value.lostTracks[0]?.lost).toBe(true);
    expect(flow.facts.value.remaining).toBe(0);
  });

  it("returns every item id sharing the normalized track", async () => {
    const f = fixture([item(20, ["DUP-1"]), item(21, ["dup 1"]), item(22, ["OTHER"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    expect(flow.affectedItemIds("DUP1")).toEqual([20, 21]);
    expect(flow.affectedItemIds("OTHER")).toEqual([22]);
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

  it("opens a shared track ticket directly without touching any item", async () => {
    const f = fixture([item(20, ["SAME"]), item(21, ["SAME"])]);
    const scanner = new ScriptedScanner();
    const flow = scanned(f, scanner);
    await flow.ready;

    flow.startScanning();
    scanner.emit("MISSING");
    expect(flow.state.value.step).toBe("unknown");

    flow.back();
    scanner.emit("same");
    expect(flow.state.value.step).toBe("ticket");
    expect(flow.state.value.activeNorm).toBe("SAME");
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

  it("lists only unscanned or already lost tracks as possible lost", async () => {
    const f = fixture([item(20, ["TRACK-1"]), item(21, ["TRACK-2"]), item(22, ["TRACK-3"])]);
    const flow = useReceivingFlow(1, deps(f, new ScriptedScanner()));
    await flow.ready;

    expect(flow.screen.value.lostTracks.map((entry) => entry.track)).toEqual([
      "TRACK-1",
      "TRACK-2",
      "TRACK-3",
    ]);

    await flow.weight("TRACK1", 100);
    expect(flow.screen.value.lostTracks.map((entry) => entry.track)).toEqual([
      "TRACK-2",
      "TRACK-3",
    ]);

    await flow.setLost("TRACK2", true);
    expect(flow.screen.value.lostTracks.map((entry) => entry.track)).toEqual([
      "TRACK-2",
      "TRACK-3",
    ]);
    expect(flow.screen.value.lostTracks.find((entry) => entry.track === "TRACK-2")?.lost).toBe(
      true,
    );
  });

  it("derives the ticket goods, split and progress as screen facts", async () => {
    const f = fixture([item(20, ["TRACK-1", "TRACK-2"]), item(21, ["DUP"]), item(22, ["DUP"])]);
    const scanner = new ScriptedScanner();
    const flow = scanned(f, scanner);
    await flow.ready;

    flow.startScanning();
    scanner.emit("track-2");
    expect(flow.screen.value.activeTrack).toBe("TRACK-2");
    expect(flow.screen.value.activeItems).toEqual([
      {
        id: 20,
        name: "Товар 20",
        customer: "Катя",
        quantity: 1,
        key: "20:1",
        weight: undefined,
      },
    ]);
    expect(flow.screen.value.splitCount).toBe(1);
    expect(flow.screen.value.progressWidth).toBe("0%");
    expect(flow.screen.value.progressText).toBe("0 / 3 трека · 0 г");
    expect(flow.screen.value.trackOptions.map((option) => option.title)).toEqual([
      "Товар 20",
      "Товар 20",
      "Товар 21, Товар 22",
    ]);

    flow.back();
    scanner.emit("dup");
    expect(flow.screen.value.activeItems.map((entry) => entry.id)).toEqual([21, 22]);
    expect(flow.screen.value.splitCount).toBe(2);
  });
});
