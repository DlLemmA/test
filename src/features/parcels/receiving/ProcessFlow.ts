// ============================================
// Parcel process entry points — the routed process page pairs this store with
// the camera scanner. Flow state and rendering live in useReceivingFlow and ui/.
// ============================================

import { customerRepository } from "@/features/customers/kernel/infrastructure";
import { parcelItemRepository, parcelRepository } from "@/features/parcels/kernel/infrastructure";
import { parcelCommands } from "@/features/shared/wiring";
import type { ReceivingStore } from "./useReceivingFlow";
import { cameraScanner, type Scanner } from "./adapters/scanner";

export type ProcessFlowStore = ReceivingStore;

export const processFlowStore: ProcessFlowStore = {
  async load(parcelId) {
    const [parcel, items, customers] = await Promise.all([
      parcelRepository.findById(parcelId),
      parcelItemRepository.findByParcelId(parcelId),
      customerRepository.findAll(),
    ]);
    if (!parcel) throw new Error("Посылка не найдена");
    return { parcel, items, customers };
  },
  async saveWeights(itemId, weightsG) {
    return parcelCommands.updateItem(itemId, { weightsG });
  },
  async markLost(itemId) {
    return parcelCommands.updateItem(itemId, { status: "lost" });
  },
  async restoreItem(itemId) {
    const item = await parcelItemRepository.findById(itemId);
    if (!item) throw new Error("Товар не найден");
    const parcel = await parcelRepository.findById(item.parcelId);
    const status = parcel?.status === "shipped" ? "shipped" : "received";
    return parcelCommands.updateItem(itemId, { status });
  },
};

export function processFlowScanner(): Scanner {
  return cameraScanner();
}
