// ============================================
// Parcel detail adapters — the only file that knows both the controller seam
// and the concrete services used by the detail screen. No adapter lives in
// the view or in the controller.
// ============================================

import { toastState } from "@/core/state";
import { useUiStore } from "@/core/stores/ui";
import { customerRepository } from "@/features/customers/kernel/infrastructure";
import { parcelItemRepository, parcelRepository } from "@/features/parcels/kernel/infrastructure";
import { isTestSession } from "@/core/auth";
import { getTestSnapshot } from "@/core/testStore";
import { Parcel } from "@/features/parcels/kernel/domain";
import { paymentDeps } from "@/features/payment/PaymentDeps";
import { getParcelStatement } from "@/features/statements/service";
import { parcelCommands } from "@/features/shared/wiring";
import type { ParcelDetailDeps } from "./useParcelDetail";
import { exportParcel, parcelExport } from "../export/exportParcel";

/** Navigation is the one adapter that belongs to the routed view. */
export function parcelDetailDeps(
  navigateToParcels: () => void,
  navigateToProcess: (parcelId: number) => void,
  navigateToTracks: (parcelId: number) => void,
): ParcelDetailDeps {
  const uiStore = useUiStore();
  return {
    loadStatement: (parcelId) => getParcelStatement(parcelId),
    receiveParcel: (parcelId, boxWeightG, shippingCostBYN) =>
      parcelCommands.receiveParcel(parcelId, boxWeightG, shippingCostBYN),
    markAsDoneParcel: (parcelId) => parcelCommands.markAsDoneParcel(parcelId),
    updateParcel: (parcelId, input) => parcelCommands.updateParcel(parcelId, input),
    shipParcel: (parcelId, boxWeightG, shippingCostBYN) =>
      parcelCommands.shipParcel(parcelId, boxWeightG, shippingCostBYN),
    updateItem: (itemId, input) => parcelCommands.updateItem(itemId, input),
    createItems: (parcelId, items) => parcelCommands.commitBatch(parcelId, [...items]),
    moveItem: (itemId, targetParcelId) => parcelCommands.moveItem(itemId, targetParcelId),
    deleteItem: (itemId) => parcelCommands.deleteItem(itemId),
    loadItem: (itemId) => parcelItemRepository.findById(itemId),
    loadCustomers: () => customerRepository.findAll(),
    loadDraftParcels: async () => {
      const parcels = isTestSession()
        ? getTestSnapshot().parcels.map((row) => Parcel.fromPersistence(row))
        : await parcelRepository.findAll();
      return parcels.filter((parcel) => parcel.status === "draft");
    },
    payment: paymentDeps(),
    exportView: (parcelId) => parcelExport.viewFor(parcelId),
    exportParcel: (parcel) => void exportParcel(parcel),
    navigateToProcess,
    navigateToTracks,
    notify: (message, type) => toastState.add({ message, type }),
    navigateToParcels,
    setCurrentParcel: (id) => uiStore.setCurrentParcelId(id),
  };
}
