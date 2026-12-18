// ============================================
// Tracks-page adapters — repositories and commands stay behind one seam so the
// controller and the view never import infrastructure.
// ============================================

import { toastState } from "@/core/state";
import { customerRepository } from "@/features/customers/kernel/infrastructure";
import { parcelItemRepository, parcelRepository } from "@/features/parcels/kernel/infrastructure";
import { parcelCommands } from "@/features/shared/wiring";
import type { ParcelTracksDeps } from "./useParcelTracks";

export const parcelTracksDeps: ParcelTracksDeps = {
  async load(parcelId) {
    const [parcel, items, customers] = await Promise.all([
      parcelRepository.findById(parcelId),
      parcelItemRepository.findByParcelId(parcelId),
      customerRepository.findAll(),
    ]);
    if (!parcel) return null;
    return { parcel, items, customers };
  },
  updateItem: (itemId, input) => parcelCommands.updateItem(itemId, input),
  notify: (message, type) => toastState.add({ message, type }),
};
