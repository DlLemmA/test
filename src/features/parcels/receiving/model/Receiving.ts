// ============================================
// Receiving flow state. One pure reducer owns every transition; the view only
// renders it and runs the writes. No camera, DOM or copy lives here.
// ============================================

import type { Customer } from "@/features/customers/kernel/domain";
import {
  itemWeightState,
  sumWeightG,
  type Parcel,
  type ParcelItem,
} from "@/features/parcels/kernel/domain";

export type ReceivingStep = "scanning" | "ticket" | "choose" | "unknown";

export interface ReceivingUnit {
  key: string;
  itemId: number;
  idx: number;
  track: string;
  norm: string;
}

export interface ReceivingState {
  readonly parcel: Parcel;
  readonly items: readonly ParcelItem[];
  readonly customers: readonly Customer[];
  readonly units: readonly ReceivingUnit[];
  readonly byKey: ReadonlyMap<string, ReceivingUnit>;
  readonly byNorm: ReadonlyMap<string, readonly ReceivingUnit[]>;
  readonly weights: ReadonlyMap<string, number>;
  readonly done: ReadonlySet<string>;
  readonly lost: ReadonlySet<number>;
  readonly step: ReceivingStep;
  readonly activeKey: string | null;
  readonly choices: readonly string[];
  readonly code: string;
  readonly pendingItemId: number | null;
}

export type ReceivingEvent =
  | { type: "startScanning" }
  | { type: "scan"; code: string }
  | { type: "choose"; key: string }
  | { type: "ticket"; key: string }
  | { type: "nextSibling" }
  | { type: "back" }
  | { type: "weight"; key: string; grams: number }
  | { type: "lost"; itemId: number }
  | { type: "restore"; itemId: number }
  | { type: "itemSaved"; item: ParcelItem };

export function normalizeTrack(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[\s'"]/g, "")
    .replace(/-/g, "");
}

export function unitKey(itemId: number, idx: number): string {
  return `${itemId}:${idx}`;
}

export function initialReceivingState(
  parcel: Parcel,
  items: readonly ParcelItem[],
  customers: readonly Customer[],
): ReceivingState {
  const units: ReceivingUnit[] = [];
  const byKey = new Map<string, ReceivingUnit>();
  const byNorm = new Map<string, ReceivingUnit[]>();

  for (const item of items) {
    item.trackNumbers.forEach((raw, idx) => {
      const track = raw.trim();
      if (!track) return;
      const unit: ReceivingUnit = {
        key: unitKey(item.id, idx),
        itemId: item.id,
        idx,
        track,
        norm: normalizeTrack(track),
      };
      units.push(unit);
      byKey.set(unit.key, unit);
      const matches = byNorm.get(unit.norm) ?? [];
      matches.push(unit);
      byNorm.set(unit.norm, matches);
    });
  }

  const weights = new Map<string, number>();
  const done = new Set<string>();
  for (const unit of units) {
    const weight = items.find((item) => item.id === unit.itemId)?.weightsG[unit.idx] ?? 0;
    if (weight > 0) {
      weights.set(unit.key, weight);
      done.add(unit.key);
    }
  }

  return {
    parcel,
    items,
    customers,
    units,
    byKey,
    byNorm,
    weights,
    done,
    lost: new Set(items.filter((item) => item.status === "lost").map((item) => item.id)),
    step: "scanning",
    activeKey: null,
    choices: [],
    code: "",
    pendingItemId: null,
  };
}

export function isUnitDone(state: ReceivingState, unit: ReceivingUnit): boolean {
  return state.done.has(unit.key) || state.lost.has(unit.itemId);
}

export function remainingUnits(state: ReceivingState): ReceivingUnit[] {
  return state.units.filter((unit) => !isUnitDone(state, unit));
}

/** Every unit that shares a normalized track with `key`, in parcel order. */
export function unitsForTrack(state: ReceivingState, key: string): readonly ReceivingUnit[] {
  const unit = state.byKey.get(key);
  if (!unit) return [];
  return state.byNorm.get(unit.norm) ?? [unit];
}

/** Items with the flow's weights applied — the same shape readiness facts expect. */
export function currentItems(state: ReceivingState): ParcelItem[] {
  return state.items.map((item) => {
    if (state.lost.has(item.id)) return item.update({ status: "lost" });
    const weightsG = item.trackNumbers.map(
      (_, idx) => state.weights.get(unitKey(item.id, idx)) ?? 0,
    );
    return item.update({ weightsG });
  });
}

export interface ReceivingFacts {
  units: number;
  weighed: number;
  remaining: number;
  totalWeightG: number;
  isRescan: boolean;
}

/** Counts come from ParcelReadiness, not from a second hand-written definition. */
export function receivingFacts(state: ReceivingState): ReceivingFacts {
  const current = currentItems(state);
  const weighed = current.reduce((total, item) => total + itemWeightState(item).filled, 0);
  return {
    units: state.units.length,
    weighed,
    remaining: remainingUnits(state).length,
    totalWeightG: sumWeightG(state.weights.values()),
    isRescan: state.parcel.status === "received",
  };
}

function openUnit(state: ReceivingState, unit: ReceivingUnit): ReceivingState {
  return { ...state, step: "ticket", activeKey: unit.key, pendingItemId: unit.itemId };
}

/** No finish step: work always lands back on the scanner/combobox. */
function advance(state: ReceivingState): ReceivingState {
  return { ...state, step: "scanning", activeKey: null, choices: [], code: "" };
}

function nextUnprocessedSibling(
  state: ReceivingState,
  itemId: number,
  excludeKey?: string,
): ReceivingUnit | undefined {
  return state.units.find(
    (unit) => unit.itemId === itemId && unit.key !== excludeKey && !isUnitDone(state, unit),
  );
}

function scan(state: ReceivingState, rawCode: string): ReceivingState {
  const code = rawCode.trim();
  if (!code) return state;
  const matches = state.byNorm.get(normalizeTrack(code)) ?? [];
  if (matches.length === 0) {
    return { ...state, step: "unknown", code, activeKey: null, choices: [] };
  }
  const preferred =
    state.pendingItemId === null
      ? undefined
      : matches.find((unit) => unit.itemId === state.pendingItemId);
  if (preferred) return openUnit(state, preferred);
  if (matches.length === 1) return openUnit(state, matches[0]!);
  return {
    ...state,
    step: "choose",
    code,
    choices: matches.map((unit) => unit.key),
    activeKey: null,
  };
}

function applyWeights(
  state: ReceivingState,
  values: readonly { key: string; grams: number }[],
): ReceivingState {
  const weights = new Map(state.weights);
  const done = new Set(state.done);
  for (const { key, grams } of values) {
    if (!state.byKey.has(key) || !Number.isFinite(grams) || grams < 0) continue;
    weights.set(key, grams);
    done.add(key);
  }
  return { ...state, weights, done };
}

/** Weights for one item in track order, ready for the write port. */
export function weightsForItem(state: ReceivingState, itemId: number): number[] {
  const item = state.items.find((candidate) => candidate.id === itemId);
  if (!item) return [];
  return item.trackNumbers.map((_, idx) => state.weights.get(unitKey(itemId, idx)) ?? 0);
}

export function receivingReducer(state: ReceivingState, event: ReceivingEvent): ReceivingState {
  switch (event.type) {
    case "startScanning":
      return { ...state, step: "scanning", activeKey: null, choices: [], code: "" };
    case "scan":
      return scan(state, event.code);
    case "choose": {
      const unit = state.byKey.get(event.key);
      return unit ? openUnit(state, unit) : state;
    }
    case "ticket": {
      const unit = state.byKey.get(event.key);
      return unit ? openUnit(state, unit) : state;
    }
    case "nextSibling": {
      const active = state.activeKey ? state.byKey.get(state.activeKey) : undefined;
      if (!active) return state;
      const next = nextUnprocessedSibling(state, active.itemId, active.key);
      return next ? openUnit(state, next) : advance(state);
    }
    case "back":
      return { ...state, step: "scanning", activeKey: null, choices: [], code: "" };
    case "weight": {
      const unit = state.byKey.get(event.key);
      if (!unit || !Number.isFinite(event.grams) || event.grams < 0) return state;
      const matched = state.byNorm.get(unit.norm) ?? [unit];
      // Integer grams; the remainder goes to the first unit in parcel order.
      const even = Math.floor(event.grams / matched.length);
      const remainder = event.grams - even * matched.length;
      const updated = applyWeights(
        state,
        matched.map((candidate, index) => ({
          key: candidate.key,
          grams: even + (index === 0 ? remainder : 0),
        })),
      );
      const next = nextUnprocessedSibling(updated, unit.itemId);
      return next ? openUnit(updated, next) : advance(updated);
    }
    case "lost": {
      const lost = new Set(state.lost);
      const done = new Set(state.done);
      lost.add(event.itemId);
      for (const unit of state.units) {
        if (unit.itemId === event.itemId) done.add(unit.key);
      }
      return advance({ ...state, lost, done });
    }
    case "restore": {
      const lost = new Set(state.lost);
      const done = new Set(state.done);
      lost.delete(event.itemId);
      for (const unit of state.units) {
        if (unit.itemId === event.itemId && !state.weights.has(unit.key)) {
          done.delete(unit.key);
        }
      }
      return advance({ ...state, lost, done });
    }
    case "itemSaved": {
      const items = state.items.map((item) => (item.id === event.item.id ? event.item : item));
      return { ...state, items };
    }
  }
}
