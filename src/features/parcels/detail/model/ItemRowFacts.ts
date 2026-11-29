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
      defaultItemStep: "tracks",
      canAddItem: parcelStatus === "draft",
      canFilterMissingTracks: parcelStatus === "draft",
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
  /** Loss is a receiving fact, not a draft or finished-ledger control. */
  showLost: boolean;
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
  isSelf: boolean,
  readiness: ItemReadinessInput = {},
): ItemRowFacts {
  const lost = item.status === "lost";
  const weightG = itemWeightG(item);
  return {
    ...itemStageFacts(parcelStatus),
    badge: lost ? parcelItemStatusInfo("lost") : null,
    showTracks: parcelStatus !== "done",
    showTrackWeights: parcelStatus === "received" && !lost,
    compactWeight:
      parcelStatus === "done" && !lost ? (weightG > 0 ? `вес ${weightG} г` : "вес не задан") : null,
    canPay: !isSelf,
    showTracksComplete: parcelStatus === "draft" || parcelStatus === "shipped",
    showLost: parcelStatus === "shipped" || parcelStatus === "received",
    canEdit: parcelStatus !== "done",
    canMove: parcelStatus === "draft",
    canDelete: parcelStatus === "draft",
    canAddTrack: parcelStatus === "draft" || parcelStatus === "shipped",
    showNoTracksHint: parcelStatus === "draft" && item.trackNumbers.length === 0,
    needsTrackConfirmation: parcelStatus === "draft" && (readiness.unconfirmed ?? false),
    needsWeight: parcelStatus === "received" && (readiness.missingWeight ?? false),
  };
}
