import { describe, expect, it } from "vitest";
import { Customer } from "@/features/customers/kernel/domain";
import type { ParcelItemStatus } from "@/core/dbSchema";
import { Parcel, ParcelItem } from "@/features/parcels/kernel/domain";
import {
  currentItems,
  initialReceivingState,
  normalizeTrack,
  receivingFacts,
  receivingReducer,
  weightsForItem,
  type ReceivingEvent,
  type ReceivingState,
} from "./Receiving";

const CREATED_AT = "2026-01-01T00:00:00.000Z";
const customers = [Customer.fromPersistence({ id: 2, name: "Катя", autoPaid: false })];

function parcel(): Parcel {
  return Parcel.create().ship().receive(600, 12);
}

function item(
  id: number,
  trackNumbers: string[],
  weightsG: number[] = [],
  status: ParcelItemStatus = "ordered",
): ParcelItem {
  return ParcelItem.fromPersistence({
    id,
    parcelId: 1,
    name: `Товар ${id}`,
    priceCNY: 10,
    priceBYN: 1.3,
    quantity: 1,
    unit: "pcs",
    customerId: 2,
    trackNumbers: JSON.stringify(trackNumbers),
    weightsG: JSON.stringify(weightsG),
    status,
    createdAt: CREATED_AT,
  });
}

function flow(items: ParcelItem[], current = parcel()): ReceivingState {
  return initialReceivingState(current, items, customers);
}

function apply(state: ReceivingState, ...events: ReceivingEvent[]): ReceivingState {
  return events.reduce(receivingReducer, state);
}

describe("receiving reducer", () => {
  it("derives units, normalized codes and already weighed/lost facts", () => {
    const state = flow([
      item(10, [" TRACK-1 "], [120]),
      item(11, ["", "TRACK-2"]),
      item(12, ["LOST-1"], [], "lost"),
    ]);

    expect(state.units.map((unit) => unit.key)).toEqual(["10:0", "11:1", "12:0"]);
    expect(state.units.map((unit) => unit.norm)).toEqual(["TRACK1", "TRACK2", "LOST1"]);
    expect([...state.done]).toEqual(["10:0"]);
    expect([...state.lost]).toEqual([12]);
    expect(state.step).toBe("scanning");
    expect(receivingFacts(state)).toMatchObject({
      units: 3,
      weighed: 1,
      remaining: 1,
      totalWeightG: 120,
      isRescan: true,
    });
  });

  it("treats case, quotes, spaces and hyphens in scanned codes as the same track", () => {
    expect(normalizeTrack(`  track '1 `)).toBe("TRACK1");
    expect(normalizeTrack("ab-12 cd")).toBe("AB12CD");

    const state = flow([item(10, ["TRACK-1"])]);
    expect(apply(state, { type: "scan", code: `"track 1"` }).step).toBe("ticket");
  });

  it("routes unknown, unique and duplicate scans without writing", () => {
    const state = flow([item(10, ["A-1"]), item(11, ["A-1"])]);

    expect(apply(state, { type: "scan", code: "NOPE" })).toMatchObject({
      step: "unknown",
      code: "NOPE",
    });
    const unique = flow([item(10, ["A-1"])]);
    expect(apply(unique, { type: "scan", code: "a-1" })).toMatchObject({
      step: "ticket",
      activeKey: "10:0",
      pendingItemId: 10,
    });
    expect(apply(state, { type: "scan", code: "A-1" })).toMatchObject({
      step: "choose",
      choices: ["10:0", "11:0"],
    });
    expect(state.step).toBe("scanning");
    expect(state.parcel.status).toBe("received");
  });

  it("prefers the last scanned item when a code is shared", () => {
    const state = flow([item(10, ["A-1"]), item(11, ["A-1"])]);
    const chosen = apply(state, { type: "scan", code: "A-1" }, { type: "choose", key: "11:0" });
    expect(apply(chosen, { type: "scan", code: "A-1" }).activeKey).toBe("11:0");
  });

  it("splits a weight across every unit with the same normalized track", () => {
    const state = flow([item(10, ["DUP-1"]), item(11, ["dup 1"]), item(12, ["DUP1"])]);

    const next = apply(state, { type: "weight", key: "10:0", grams: 100 });

    expect(weightsForItem(next, 10)).toEqual([34]);
    expect(weightsForItem(next, 11)).toEqual([33]);
    expect(weightsForItem(next, 12)).toEqual([33]);
    expect([...next.done]).toEqual(["10:0", "11:0", "12:0"]);
    expect(receivingFacts(next)).toMatchObject({ weighed: 3, remaining: 0, totalWeightG: 100 });
    expect(next.step).toBe("scanning");
  });

  it("opens the next sibling track after a weight and returns to scanning after the last", () => {
    const state = flow([item(10, ["A-1", "A-2"]), item(11, ["B-1"])]);

    const first = apply(state, { type: "weight", key: "10:0", grams: 100 });
    expect(first.step).toBe("ticket");
    expect(first.activeKey).toBe("10:1");
    expect(weightsForItem(first, 10)).toEqual([100, 0]);

    const done = apply(first, { type: "weight", key: "10:1", grams: 200 });
    expect(done.step).toBe("scanning");
    expect(done.activeKey).toBeNull();
    expect(weightsForItem(done, 10)).toEqual([100, 200]);
    expect(receivingFacts(done).remaining).toBe(1);
  });

  it("treats a saved 0 g as a processed track and still walks siblings", () => {
    const state = flow([item(10, ["A-1", "A-2"]), item(11, ["B-1"])]);

    const skipped = apply(state, { type: "weight", key: "10:0", grams: 0 });
    expect([...skipped.done]).toEqual(["10:0"]);
    expect(skipped.step).toBe("ticket");
    expect(skipped.activeKey).toBe("10:1");
    expect(weightsForItem(skipped, 10)).toEqual([0, 0]);

    const done = apply(skipped, { type: "weight", key: "10:1", grams: 0 });
    expect(done.step).toBe("scanning");
    expect(receivingFacts(done)).toMatchObject({ weighed: 0, remaining: 1 });
  });

  it("counts lost items as processed and restores their remaining tracks", () => {
    const state = apply(flow([item(10, ["A-1"]), item(11, ["B-1"])]), {
      type: "weight",
      key: "10:0",
      grams: 80,
    });

    const lost = apply(state, { type: "lost", itemId: 11 });
    expect(receivingFacts(lost).remaining).toBe(0);
    expect(receivingFacts(lost).totalWeightG).toBe(80);
    expect(lost.step).toBe("scanning");

    const restored = apply(lost, { type: "restore", itemId: 11 });
    expect([...restored.lost]).toEqual([]);
    expect(receivingFacts(restored).remaining).toBe(1);
    expect(restored.step).toBe("scanning");
  });

  it("keeps a saved 0 g track processed after an item is restored", () => {
    const state = apply(flow([item(10, ["A-1"])]), {
      type: "weight",
      key: "10:0",
      grams: 0,
    });
    expect([...state.done]).toEqual(["10:0"]);

    const lost = apply(state, { type: "lost", itemId: 10 });
    const restored = apply(lost, { type: "restore", itemId: 10 });

    expect([...restored.done]).toEqual(["10:0"]);
    expect(receivingFacts(restored).remaining).toBe(0);
  });

  it("keeps weighed grams in the total after an item is marked lost", () => {
    const state = apply(flow([item(10, ["A-1"])]), {
      type: "weight",
      key: "10:0",
      grams: 80,
    });

    expect(receivingFacts(apply(state, { type: "lost", itemId: 10 })).totalWeightG).toBe(80);
  });

  it("opens the chosen unit when a track is ambiguous", () => {
    const state = flow([item(10, ["SAME"]), item(11, ["SAME"])]);
    const choose = apply(state, { type: "scan", code: "same" });

    expect(choose).toMatchObject({ step: "choose", code: "same", choices: ["10:0", "11:0"] });
    expect(apply(choose, { type: "choose", key: "11:0" })).toMatchObject({
      step: "ticket",
      activeKey: "11:0",
      pendingItemId: 11,
    });
  });

  it("goes back to scanning and clears the ticket", () => {
    const state = apply(flow([item(10, ["A-1"])]), { type: "scan", code: "A-1" });
    expect(apply(state, { type: "back" })).toMatchObject({
      step: "scanning",
      activeKey: null,
      choices: [],
      code: "",
    });
  });

  it("walks unprocessed siblings and falls back to scanning", () => {
    const state = apply(flow([item(10, ["A-1", "A-2"])]), { type: "scan", code: "A-1" });
    const next = apply(state, { type: "nextSibling" });
    expect(next.activeKey).toBe("10:1");

    const last = apply(next, { type: "weight", key: "10:1", grams: 20 });
    expect(apply(last, { type: "nextSibling" }).step).toBe("scanning");
  });

  it("ignores empty track placeholders and counts current item weights", () => {
    const state = flow([item(10, ["", "A-2"])]);
    const next = apply(state, { type: "weight", key: "10:1", grams: 90 });

    expect(currentItems(next)[0]?.weightsG).toEqual([0, 90]);
    expect(receivingFacts(next)).toMatchObject({ weighed: 1, remaining: 0 });
  });

  it("never changes the parcel status and never mutates the previous state", () => {
    const state = flow([item(10, ["A-1"])]);
    const saved = item(10, ["A-1"], [100]);
    const next = apply(
      state,
      { type: "weight", key: "10:0", grams: 100 },
      { type: "itemSaved", item: saved },
    );

    expect(next.parcel.status).toBe("received");
    expect(next.items[0]?.weightsG).toEqual([100]);
    expect(state.step).toBe("scanning");
    expect(state.weights.size).toBe(0);
    expect([...state.done]).toEqual([]);
  });
});
