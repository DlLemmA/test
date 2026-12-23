// Which facts earn space in an item row depends on the parcel's stage.
// Draft and shipped are about tracks, receiving is about weight, done is about money.
// One module owns those decisions; row and screen views only render the facts.
import type { ParcelItemStatus, ParcelStatus } from "@/core/dbSchema";
import { itemWeightG } from "@/features/parcels/kernel/domain";
import {
  parcelItemStatusInfo,
  type StatusInfo,
} from "@/features/parcels/kernel/presentation/ParcelStatusInfo";

export type ItemFormStep = "main" | "tracks" | "weights";

/** Stage facts shared by a row and by the goods section around the rows. */
export interface ItemStageFacts {
  defaultItemStep: ItemFormStep;
  canAddItem: boolean;
  canFilterMissingTracks: boolean;
  canFilterMissingWeights: boolean;
}

export function itemStageFacts(parcelStatus: ParcelStatus): ItemStageFacts {
  if (parcelStatus === "draft" || parcelStatus === "shipped") {
    return {
      // Tracks have their own page; the wizard opens on item facts.
      defaultItemStep: "main",
      canAddItem: parcelStatus === "draft",
      canFilterMissingTracks: false,
      canFilterMissingWeights: false,
    };
  }
  if (parcelStatus === "received") {
    return {
      defaultItemStep: "weights",
      canAddItem: false,
      canFilterMissingTracks: false,
      canFilterMissingWeights: true,
    };
  }
  return {
    defaultItemStep: "main",
    canAddItem: false,
    canFilterMissingTracks: false,
    canFilterMissingWeights: false,
  };
}

export interface ItemFactsInput {
  status: ParcelItemStatus;
  weightsG: readonly number[];
  trackNumbers: readonly string[];
  lostTracks?: readonly boolean[];
}

/** Readiness ids come from the parcel read model, never from a second predicate chain. */
export interface ItemReadinessInput {
  unconfirmed?: boolean;
  missingWeight?: boolean;
}

export interface ItemRowFacts extends ItemStageFacts {
  /** Only a lost item needs a status badge; normal states are shown by their facts. */
  badge: StatusInfo | null;
  showTracks: boolean;
  showTrackWeights: boolean;
  compactWeight: string | null;
  canPay: boolean;
  /** Confirmation belongs to the stages where tracks can still be corrected. */
  showTracksComplete: boolean;
  canEdit: boolean;
  canMove: boolean;
  canDelete: boolean;
  canAddTrack: boolean;
  showNoTracksHint: boolean;
  needsTrackConfirmation: boolean;
  needsWeight: boolean;
}

export function itemRowFacts(
  parcelStatus: ParcelStatus,
  item: ItemFactsInput,
  autoPaid: boolean,
  readiness: ItemReadinessInput = {},
): ItemRowFacts {
  const allTracksLost =
    item.trackNumbers.length > 0 &&
    item.trackNumbers.every((_, idx) => item.lostTracks?.[idx] === true);
  const lost = item.status === "lost" || allTracksLost;
  const weightG = itemWeightG(item);
  const receiving = parcelStatus === "received";
  return {
    ...itemStageFacts(parcelStatus),
    badge: lost ? parcelItemStatusInfo("lost") : null,
    // Draft/shipped tracks live on the dedicated tracks page; receiving still shows
    // track+weight pairs because that is how goods are identified and weighed.
    showTracks: receiving,
    showTrackWeights: receiving && !lost,
    compactWeight:
      parcelStatus === "done" && !lost ? (weightG > 0 ? `вес ${weightG} г` : "вес не задан") : null,
    canPay: !autoPaid,
    showTracksComplete: false,
    canEdit: parcelStatus !== "done",
    canMove: parcelStatus === "draft",
    canDelete: parcelStatus === "draft",
    canAddTrack: false,
    showNoTracksHint: false,
    needsTrackConfirmation: false,
    needsWeight: receiving && (readiness.missingWeight ?? false),
  };
}
