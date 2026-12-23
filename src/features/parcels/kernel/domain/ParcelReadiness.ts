// ============================================
// Parcel readiness — the single in-process home for "can we advance?" rules.
// It returns facts and reason codes; ui/ is responsible for turning them into copy.
// ============================================

import type { Parcel } from "./Parcel";
import { isTrackLost, type ParcelItem } from "./ParcelItem";

export type ReadinessReason =
  | "wrongStatus"
  | "parcelEmpty"
  | "tracksNotConfirmed"
  | "weightsMissing";

export type ReadinessIssue = {
  reason: ReadinessReason;
  /** Items responsible for the issue; empty when the parcel itself is the subject. */
  itemIds: number[];
};

export type Readiness = {
  ok: boolean;
  issues: ReadinessIssue[];
};

export type ParcelReadiness = {
  ship: Readiness;
  completeTracks: Readiness;
  finish: Readiness;
};

export type TrackState = "none" | "partial" | "ready" | "confirmed";
export type ItemTrackState = { filled: number; needed: number; state: TrackState };
export type ItemWeightState = { filled: number; needed: number; ok: boolean };

/** Track counts come from the data; the manual confirmation flag is authoritative for transitions. */
export function itemTrackState(item: ParcelItem): ItemTrackState {
  const filled = item.trackNumbers.filter((track) => track.trim() !== "").length;
  const needed = Math.max(item.quantity, item.trackNumbers.length);
  const state: TrackState =
    filled === 0
      ? "none"
      : item.tracksCompleted
        ? "confirmed"
        : filled >= needed
          ? "ready"
          : "partial";
  return { filled, needed, state };
}

/** Items still waiting for the manual "Треки заполнены" confirmation. */
export function itemsWithUnconfirmedTracks(items: readonly ParcelItem[]): ParcelItem[] {
  return items.filter((item) => !item.tracksCompleted);
}

export function itemWeightState(item: ParcelItem): ItemWeightState {
  const needed = item.trackNumbers.length;
  let filled = 0;
  for (let idx = 0; idx < needed; idx++) {
    if (isTrackLost(item, idx) || (item.weightsG[idx] ?? 0) > 0) filled += 1;
  }
  return { filled, needed, ok: filled === needed };
}

/** Tracked items whose missing weights would block finishing; lost tracks are exempt. */
export function itemsWithMissingWeights(items: readonly ParcelItem[]): ParcelItem[] {
  return items.filter((item) => item.trackNumbers.length > 0 && !itemWeightState(item).ok);
}

function issue(reason: ReadinessReason, itemIds: number[] = []): ReadinessIssue {
  return { reason, itemIds };
}

function result(issues: ReadinessIssue[]): Readiness {
  return { ok: issues.length === 0, issues };
}

export function parcelReadiness(parcel: Parcel, items: readonly ParcelItem[]): ParcelReadiness {
  const unconfirmed = itemsWithUnconfirmedTracks(items).map((item) => item.id);
  const unweighed = itemsWithMissingWeights(items).map((item) => item.id);

  const ship: ReadinessIssue[] = [];
  if (parcel.status !== "draft") ship.push(issue("wrongStatus"));
  if (items.length === 0) ship.push(issue("parcelEmpty"));
  if (unconfirmed.length > 0) ship.push(issue("tracksNotConfirmed", unconfirmed));

  const completeTracks: ReadinessIssue[] = [];
  if (parcel.status !== "draft" && parcel.status !== "shipped") {
    completeTracks.push(issue("wrongStatus"));
  }
  if (unconfirmed.length > 0) completeTracks.push(issue("tracksNotConfirmed", unconfirmed));

  const finish: ReadinessIssue[] = [];
  if (parcel.status !== "received") finish.push(issue("wrongStatus"));
  if (unweighed.length > 0) finish.push(issue("weightsMissing", unweighed));

  return {
    ship: result(ship),
    completeTracks: result(completeTracks),
    finish: result(finish),
  };
}
