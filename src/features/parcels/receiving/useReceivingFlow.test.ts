// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import { ScriptedScanner } from "./adapters/scanner";
import { useReceivingFlow, type ReceivingFlowDeps, type ReceivingStore } from "./useReceivingFlow";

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
});
