// ============================================
// Parcel export wiring — one deep module with the browser/SheetJS adapter.
// Screens call `exportParcel` to start; feedback comes from `parcelExport`.
// ============================================

import { toastState } from "@/core/state";
import type { Parcel } from "@/features/parcels/kernel/domain";
import { excelExportDelivery } from "./ExcelExportDelivery";
import { createParcelExport } from "./ParcelExport";

export const parcelExport = createParcelExport({
  delivery: excelExportDelivery,
  notify: (toast) => {
    toastState.add(toast);
  },
  logError: (error) => console.error(error),
});

export function exportParcel(parcel: Parcel): Promise<void> {
  return parcelExport.start(parcel);
}

export type { ParcelExportPhase, ParcelExportView } from "./ParcelExport";
