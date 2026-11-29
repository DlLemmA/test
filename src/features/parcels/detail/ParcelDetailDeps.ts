// ============================================
// Parcel detail adapters — the only file that knows both the controller seam
// and the concrete services used by the detail screen. No adapter lives in
// the view or in the controller.
// ============================================

import { toastState, uiState } from "@/core/state";
import { getParcelStatement } from "@/features/statements/service";
import { parcelCommands, paymentService } from "@/features/shared/wiring";
import { openReceiveFlow } from "../receiving/ReceiveFlow";
import type { ParcelDetailDeps } from "./useParcelDetail";
import { exportParcel, parcelExportState } from "../export/exportParcel";

/** Navigation is the one adapter that belongs to the routed view. */
export function parcelDetailDeps(navigateToParcels: () => void): ParcelDetailDeps {
  return {
    loadStatement: (parcelId) => getParcelStatement(parcelId),
    receiveParcel: (parcelId, boxWeightG, shippingCostBYN) =>
      parcelCommands.receiveParcel(parcelId, boxWeightG, shippingCostBYN),
    markAsDoneParcel: (parcelId) => parcelCommands.markAsDoneParcel(parcelId),
    updateItem: (itemId, input) => parcelCommands.updateItem(itemId, input),
    deleteItem: (itemId) => parcelCommands.deleteItem(itemId),
    setParcelPayment: (parcelId, customerId, itemIds, paid, shipping) =>
      paymentService.setParcelPayment(parcelId, customerId, itemIds, paid, shipping),
    toggleShippingPayment: (parcelId, customerId) =>
      paymentService.toggleShippingPayment(parcelId, customerId),
    toggleItemPayment: (parcelId, itemId, customerId) =>
      paymentService.toggleItemPayment(parcelId, itemId, customerId),
    exportState: parcelExportState,
    exportParcel: (parcel) => void exportParcel(parcel),
    openReceiveFlow: (parcel, onComplete) => void openReceiveFlow(parcel, onComplete),
    notify: (message, type) => toastState.add({ message, type }),
    navigateToParcels,
    setCurrentParcel: (id) => uiState.setCurrentParcelId(id),
  };
}
