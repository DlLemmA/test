// ============================================
// Receiving flow state. One pure reducer owns every transition; the view only
// renders it and runs the writes. No camera, DOM or copy lives here.
//
// The scanned unit is a track, not a piece of a particular good: the worker
// scans the label in hand, the app finds every item whose track matches, and
// the entered weight is split across those items. A missing track is also a
// track-level fact: a scanned/weighed track can never be marked lost.
// ============================================

import type { Customer } from "@/features/customers/kernel/domain";
import { sumWeightG, type Parcel, type ParcelItem } from "@/features/parcels/kernel/domain";

export type ReceivingStep = "scanning" | "ticket" | "unknown";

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
  /** Unit keys (`itemId:idx`) whose track is marked lost. */
  readonly lost: ReadonlySet<string>;
  readonly step: ReceivingStep;
  readonly activeNorm: string | null;
  readonly code: string;
}

export type ReceivingEvent =
  | { type: "startScanning" }
  | { type: "scan"; code: string }
  | { type: "back" }
  | { type: "weight"; norm: string; grams: number }
  | { type: "shares"; norm: string; shares: readonly { key: string; grams: number }[] }
  | { type: "lost"; norm: string }
  | { type: "restore"; norm: string }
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

  const lost = new Set<string>();
  for (const unit of units) {
    const item = items.find((candidate) => candidate.id === unit.itemId);
    if (!item) continue;
    if (item.status === "lost" || item.lostTracks[unit.idx] === true) lost.add(unit.key);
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
    lost,
    step: "scanning",
    activeNorm: null,
    code: "",
  };
}

export function isUnitDone(state: ReceivingState, unit: ReceivingUnit): boolean {
  return state.done.has(unit.key) || state.lost.has(unit.key);
}

/** Every unit that shares a normalized track, in parcel order. */
export function trackUnits(state: ReceivingState, norm: string): readonly ReceivingUnit[] {
  return state.byNorm.get(norm) ?? [];
}

/** A track is complete once every item sharing it is weighed or marked lost. */
export function isTrackDone(state: ReceivingState, norm: string): boolean {
  const units = trackUnits(state, norm);
  return units.length > 0 && units.every((unit) => isUnitDone(state, unit));
}

export function remainingTracks(state: ReceivingState): string[] {
  return [...state.byNorm.keys()].filter((norm) => !isTrackDone(state, norm));
}

/** Items with the flow's weights and lost tracks applied — readiness sees the same shape. */
export function currentItems(state: ReceivingState): ParcelItem[] {
  return state.items.map((item) => {
    const weightsG = item.trackNumbers.map(
      (_, idx) => state.weights.get(unitKey(item.id, idx)) ?? 0,
    );
    const lostTracks = item.trackNumbers.map(
      (_, idx) => item.status === "lost" || state.lost.has(unitKey(item.id, idx)),
    );
    return item.update({ weightsG, lostTracks });
  });
}

export interface ReceivingFacts {
  /** Distinct tracks in the parcel: a track shared by goods counts once. */
  tracks: number;
  processed: number;
  remaining: number;
  totalWeightG: number;
  isRescan: boolean;
}

export function receivingFacts(state: ReceivingState): ReceivingFacts {
  const tracks = state.byNorm.size;
  const remaining = remainingTracks(state).length;
  return {
    tracks,
    processed: tracks - remaining,
    remaining,
    totalWeightG: sumWeightG(state.weights.values()),
    isRescan: state.parcel.status === "received",
  };
}

/** No finish step: work always lands back on the scanner/combobox. */
function advance(state: ReceivingState): ReceivingState {
  return { ...state, step: "scanning", activeNorm: null, code: "" };
}

function openTrack(state: ReceivingState, norm: string): ReceivingState {
  return { ...state, step: "ticket", activeNorm: norm, code: "" };
}

function scan(state: ReceivingState, rawCode: string): ReceivingState {
  const code = rawCode.trim();
  if (!code) return state;
  const norm = normalizeTrack(code);
  if (!state.byNorm.has(norm)) {
    return { ...state, step: "unknown", code, activeNorm: null };
  }
  return openTrack(state, norm);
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
    case "back":
      return advance(state);
    case "scan":
      return scan(state, event.code);
    case "weight": {
      const matched = state.byNorm.get(event.norm) ?? [];
      if (!matched.length || !Number.isFinite(event.grams) || event.grams < 0) return state;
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
      // Scanning a track that was marked lost means it was found after all.
      const lost = new Set(updated.lost);
      for (const unit of matched) lost.delete(unit.key);
      // Always go back to the scanner: the next label on the desk is unknown.
      return advance({ ...updated, lost });
    }
    case "shares": {
      const matched = state.byNorm.get(event.norm) ?? [];
      if (!matched.length) return state;
      const byKey = new Map(event.shares.map((share) => [share.key, share.grams]));
      const values: { key: string; grams: number }[] = [];
      for (const unit of matched) {
        const grams = byKey.get(unit.key);
        if (grams === undefined || !Number.isFinite(grams) || grams < 0) return state;
        values.push({ key: unit.key, grams });
      }
      const updated = applyWeights(state, values);
      const lost = new Set(updated.lost);
      for (const unit of matched) lost.delete(unit.key);
      return advance({ ...updated, lost });
    }
    case "lost": {
      const matched = state.byNorm.get(event.norm) ?? [];
      if (!matched.length) return state;
      // A scanned or weighed track was physically in hand and cannot be lost.
      if (matched.some((unit) => state.done.has(unit.key))) return state;
      const lost = new Set(state.lost);
      for (const unit of matched) lost.add(unit.key);
      return advance({ ...state, lost });
    }
    case "restore": {
      const matched = state.byNorm.get(event.norm) ?? [];
      if (!matched.length) return state;
      const lost = new Set(state.lost);
      for (const unit of matched) lost.delete(unit.key);
      return advance({ ...state, lost });
    }
    case "itemSaved": {
      const items = state.items.map((item) => (item.id === event.item.id ? event.item : item));
      return { ...state, items };
    }
  }
}
