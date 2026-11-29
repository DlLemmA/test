// ============================================
// Parcel read model — one pure answer to "what is true about this parcel?".
// The readiness reasons stay in the domain; reason -> copy and reason -> row
// flag hops live here instead of in pass-through micro-modules.
// ============================================

import { t } from "@/core/utils";
import {
  parcelReadiness,
  type Parcel,
  type ParcelItem,
  type ParcelReadiness,
  type ReadinessIssue,
  type ReadinessReason,
} from "@/features/parcels/kernel/domain";
import { ITEM_BARE_FORMS, parcelDate, type DateBadge } from "./ParcelPresentation";

export type ParcelReadModel = {
  date: DateBadge;
  title: string;
  nextStep: string;
  readiness: ParcelReadiness;
  /** Ids behind the detail screen's "needs a fact" filters and counts. */
  unconfirmedItemIds: ReadonlySet<number>;
  missingWeightItemIds: ReadonlySet<number>;
  shipBlockMessage: string | null;
  finishBlockMessage: string | null;
  finishHint: string | null;
};

function idsFor(issues: readonly ReadinessIssue[], reason: ReadinessReason): number[] {
  return issues.filter((issue) => issue.reason === reason).flatMap((issue) => issue.itemIds);
}

function nextStep(status: Parcel["status"]): string {
  switch (status) {
    case "draft":
      return "Ждёт отправления";
    case "shipped":
      return "Ждёт получения";
    case "received":
      return "Ждёт распределения";
    case "done":
      return "Завершена";
  }
}

/**
 * Build every screen-ready fact from one parcel and its items. Pure and
 * in-process: no adapters, no reactive state, no side effects.
 */
export function parcelReadModel(
  parcel: Parcel,
  items: readonly ParcelItem[] = [],
): ParcelReadModel {
  const readiness = parcelReadiness(parcel, items);
  const shipIssue = readiness.ship.issues.find(
    (issue) => issue.reason === "parcelEmpty" || issue.reason === "tracksNotConfirmed",
  );
  const missingIssue = readiness.finish.issues.find((issue) => issue.reason === "weightsMissing");
  const missingIds = new Set(missingIssue?.itemIds ?? []);
  const missingNames = items
    .filter((item) => missingIds.has(item.id))
    .map((item) => `«${item.name}»`)
    .join(", ");

  return {
    date: parcelDate(parcel),
    title: parcel.name || `Посылка №${parcel.id}`,
    nextStep: nextStep(parcel.status),
    readiness,
    unconfirmedItemIds: new Set([
      ...idsFor(readiness.ship.issues, "tracksNotConfirmed"),
      ...idsFor(readiness.completeTracks.issues, "tracksNotConfirmed"),
    ]),
    missingWeightItemIds: missingIds,
    shipBlockMessage:
      shipIssue?.reason === "parcelEmpty"
        ? "Нельзя отправить пустую посылку. Добавьте хотя бы один товар."
        : shipIssue
          ? `У ${t(ITEM_BARE_FORMS, shipIssue.itemIds.length)} не отмечены «Треки заполнены». Откройте товар, проверьте треки и поставьте галочку.`
          : null,
    finishBlockMessage: missingIssue
      ? `Нельзя завершить: не взвешены ${missingNames}. Взвесьте треки или отметьте товар потерянным.`
      : null,
    finishHint: missingIssue ? "Взвесьте все треки или отметьте товар потерянным" : null,
  };
}
