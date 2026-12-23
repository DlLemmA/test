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
  trackUnits,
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
  lostTracks: boolean[] = [],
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
    lostTracks: JSON.stringify(lostTracks),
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
  it("derives units, normalized codes and track-based facts", () => {
    const state = flow([
      item(10, [" TRACK-1 "], [120]),
      item(11, ["", "TRACK-2"]),
      item(12, ["LOST-1"], [], "lost"),
    ]);

    expect(state.units.map((unit) => unit.key)).toEqual(["10:0", "11:1", "12:0"]);
    expect(state.units.map((unit) => unit.norm)).toEqual(["TRACK1", "TRACK2", "LOST1"]);
    expect([...state.done]).toEqual(["10:0"]);
    expect([...state.lost]).toEqual(["12:0"]);
    expect(state.step).toBe("scanning");
    expect(receivingFacts(state)).toMatchObject({
      tracks: 3,
      processed: 2,
      remaining: 1,
      totalWeightG: 120,
      isRescan: true,
    });
  });

  it("treats case, quotes, spaces and hyphens in scanned codes as the same track", () => {
    expect(normalizeTrack(`  track '1 `)).toBe("TRACK1");
    expect(normalizeTrack("ab-12 cd")).toBe("AB12CD");

    const state = flow([item(10, ["TRACK-1"])]);
    expect(apply(state, { type: "scan", code: `"track 1"` })).toMatchObject({
      step: "ticket",
      activeNorm: "TRACK1",
    });
  });

  it("opens the scanned track without asking which item owns a shared code", () => {
    const state = flow([item(10, ["A-1"]), item(11, ["A-1"])]);

    expect(apply(state, { type: "scan", code: "NOPE" })).toMatchObject({
      step: "unknown",
      code: "NOPE",
      activeNorm: null,
    });
    const unique = flow([item(10, ["A-1"])]);
    expect(apply(unique, { type: "scan", code: "a-1" })).toMatchObject({
      step: "ticket",
      activeNorm: "A1",
    });
    expect(apply(state, { type: "scan", code: "a 1" })).toMatchObject({
      step: "ticket",
      activeNorm: "A1",
    });
    expect(trackUnits(state, "A1").map((unit) => unit.key)).toEqual(["10:0", "11:0"]);
    expect(state.step).toBe("scanning");
    expect(state.parcel.status).toBe("received");
  });

  it("splits a weight across every item sharing the normalized track", () => {
    const state = flow([item(10, ["DUP-1"]), item(11, ["dup 1"]), item(12, ["DUP1"])]);

    const next = apply(state, { type: "weight", norm: "DUP1", grams: 100 });

    expect(weightsForItem(next, 10)).toEqual([34]);
    expect(weightsForItem(next, 11)).toEqual([33]);
    expect(weightsForItem(next, 12)).toEqual([33]);
    expect([...next.done]).toEqual(["10:0", "11:0", "12:0"]);
    expect(receivingFacts(next)).toMatchObject({ tracks: 1, processed: 1, remaining: 0 });
    expect(receivingFacts(next).totalWeightG).toBe(100);
    expect(next.step).toBe("scanning");
    expect(next.activeNorm).toBeNull();
  });

  it("accepts explicit per-item shares and clears loss on the scanned track", () => {
    const state = flow([item(10, ["SAME"]), item(11, ["SAME"])], parcel());
    const lost = apply(state, { type: "lost", norm: "SAME" });
    const next = apply(lost, {
      type: "shares",
      norm: "SAME",
      shares: [
        { key: "10:0", grams: 120 },
        { key: "11:0", grams: 180 },
      ],
    });

    expect(weightsForItem(next, 10)).toEqual([120]);
    expect(weightsForItem(next, 11)).toEqual([180]);
    expect([...next.lost]).toEqual([]);
    expect(receivingFacts(next).totalWeightG).toBe(300);
    expect(next.step).toBe("scanning");
  });

  it("rejects shares that do not cover every matching unit", () => {
    const state = flow([item(10, ["SAME"]), item(11, ["SAME"])]);
    expect(
      apply(state, {
        type: "shares",
        norm: "SAME",
        shares: [{ key: "10:0", grams: 120 }],
      }),
    ).toBe(state);
  });

  it("returns to scanning after a weight instead of advancing to a sibling track", () => {
    const state = flow([item(10, ["A-1", "A-2"]), item(11, ["B-1"])]);

    const weighed = apply(state, { type: "weight", norm: "A1", grams: 100 });
    expect(weighed.step).toBe("scanning");
    expect(weighed.activeNorm).toBeNull();
    expect(weightsForItem(weighed, 10)).toEqual([100, 0]);
    expect(receivingFacts(weighed)).toMatchObject({
      tracks: 3,
      processed: 1,
      remaining: 2,
    });

    const second = apply(weighed, { type: "weight", norm: "A2", grams: 200 });
    expect(second.step).toBe("scanning");
    expect(weightsForItem(second, 10)).toEqual([100, 200]);
    expect(receivingFacts(second)).toMatchObject({ processed: 2, remaining: 1 });
  });

  it("treats a saved 0 g as a processed track and returns to scanning", () => {
    const state = flow([item(10, ["A-1", "A-2"]), item(11, ["B-1"])]);

    const skipped = apply(state, { type: "weight", norm: "A1", grams: 0 });
    expect([...skipped.done]).toEqual(["10:0"]);
    expect(skipped.step).toBe("scanning");
    expect(weightsForItem(skipped, 10)).toEqual([0, 0]);
    expect(receivingFacts(skipped)).toMatchObject({
      tracks: 3,
      processed: 1,
      remaining: 2,
    });
  });

  it("tracks loss per track: a lost track counts as processed and can be restored", () => {
    const state = apply(flow([item(10, ["A-1", "A-2"])]), { type: "lost", norm: "A2" });

    expect([...state.lost]).toEqual(["10:1"]);
    expect(receivingFacts(state)).toMatchObject({ tracks: 2, processed: 1, remaining: 1 });
    expect(currentItems(state)[0]?.lostTracks).toEqual([false, true]);

    const restored = apply(state, { type: "restore", norm: "A2" });
    expect([...restored.lost]).toEqual([]);
    expect(receivingFacts(restored)).toMatchObject({ processed: 0, remaining: 2 });
    expect(restored.step).toBe("scanning");
  });

  it("marks only the missing track lost, not the other track of the same item", () => {
    const state = apply(flow([item(10, ["A-1"]), item(11, ["B-1"])]), {
      type: "weight",
      norm: "A1",
      grams: 80,
    });

    const lost = apply(state, { type: "lost", norm: "B1" });
    expect(receivingFacts(lost)).toMatchObject({ tracks: 2, processed: 2, remaining: 0 });
    expect(receivingFacts(lost).totalWeightG).toBe(80);
    expect(lost.step).toBe("scanning");
  });

  it("starts from persisted lost tracks and legacy whole-item loss", () => {
    const state = flow([
      item(10, ["A-1", "A-2"], [100, 0], "ordered", [false, true]),
      item(11, ["B-1"], [], "lost"),
    ]);

    expect([...state.lost]).toEqual(["10:1", "11:0"]);
    expect(receivingFacts(state)).toMatchObject({ tracks: 3, processed: 3, remaining: 0 });
  });

  it("forbids marking a scanned or weighed track lost", () => {
    const state = flow([item(10, ["A-1"]), item(11, ["B-1"])]);

    const weighed = apply(state, { type: "weight", norm: "A1", grams: 80 });
    expect(apply(weighed, { type: "lost", norm: "A1" })).toBe(weighed);

    const skipped = apply(state, { type: "weight", norm: "A1", grams: 0 });
    expect(apply(skipped, { type: "lost", norm: "A1" })).toBe(skipped);

    const lost = apply(state, { type: "lost", norm: "B1" });
    expect([...lost.lost]).toEqual(["11:0"]);
  });

  it("keeps weighed grams in the total after another track is marked lost", () => {
    const state = apply(flow([item(10, ["A-1"]), item(11, ["B-1"])]), {
      type: "weight",
      norm: "A1",
      grams: 80,
    });

    const lost = apply(state, { type: "lost", norm: "B1" });
    expect(receivingFacts(lost).totalWeightG).toBe(80);
    expect(lost.step).toBe("scanning");
  });

  it("clears loss when a lost track is scanned and weighed", () => {
    const state = apply(flow([item(10, ["A-1"])]), { type: "lost", norm: "A1" });
    const scanned = apply(state, { type: "scan", code: "A-1" });
    expect(scanned.step).toBe("ticket");
    const weighed = apply(scanned, { type: "weight", norm: "A1", grams: 120 });
    expect([...weighed.lost]).toEqual([]);
    expect(weightsForItem(weighed, 10)).toEqual([120]);
    expect(receivingFacts(weighed)).toMatchObject({ processed: 1, remaining: 0 });
  });

  it("reopens a known track for a reweigh and goes back to scanning", () => {
    const state = flow([item(10, ["A-1"], [120])]);
    const rescanned = apply(state, { type: "scan", code: "a-1" });
    expect(rescanned).toMatchObject({ step: "ticket", activeNorm: "A1" });

    const reweighed = apply(rescanned, { type: "weight", norm: "A1", grams: 150 });
    expect(weightsForItem(reweighed, 10)).toEqual([150]);
    expect(reweighed.step).toBe("scanning");
  });

  it("goes back to scanning and clears the ticket", () => {
    const state = apply(flow([item(10, ["A-1"])]), { type: "scan", code: "A-1" });
    expect(apply(state, { type: "back" })).toMatchObject({
      step: "scanning",
      activeNorm: null,
      code: "",
    });
  });

  it("ignores empty track placeholders and counts current item weights", () => {
    const state = flow([item(10, ["", "A-2"])]);
    const next = apply(state, { type: "weight", norm: "A2", grams: 90 });

    expect(currentItems(next)[0]?.weightsG).toEqual([0, 90]);
    expect(receivingFacts(next)).toMatchObject({ tracks: 1, processed: 1, remaining: 0 });
  });

  it("never changes the parcel status and never mutates the previous state", () => {
    const state = flow([item(10, ["A-1"])]);
    const saved = item(10, ["A-1"], [100]);
    const next = apply(
      state,
      { type: "weight", norm: "A1", grams: 100 },
      { type: "itemSaved", item: saved },
    );

    expect(next.parcel.status).toBe("received");
    expect(next.items[0]?.weightsG).toEqual([100]);
    expect(state.step).toBe("scanning");
    expect(state.weights.size).toBe(0);
    expect([...state.done]).toEqual([]);
  });
});
