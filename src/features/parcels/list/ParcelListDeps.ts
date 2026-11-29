// ============================================
// List adapters — the only place the list screen reaches another capability.
// ============================================

import type { Parcel } from "@/features/parcels/kernel/domain";
import { exportParcel } from "../export/exportParcel";

export interface ParcelListDeps {
  exportParcel(parcel: Parcel): Promise<void>;
}

export function parcelListDeps(): ParcelListDeps {
  return {
    exportParcel: (parcel) => exportParcel(parcel),
  };
}
