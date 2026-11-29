// ============================================
// Parcel add adapters — the only file that knows the concrete repositories.
// The view receives ready options through this seam and never imports infra.
// ============================================

import type { Customer } from "@/features/customers/kernel/domain";
import { customerRepository } from "@/features/customers/kernel/infrastructure";
import type { Parcel } from "@/features/parcels/kernel/domain";
import { parcelRepository } from "@/features/parcels/kernel/infrastructure";

export type ParcelAddOptions = {
  drafts: Parcel[];
  customers: Customer[];
};

export type ParcelAddDeps = {
  loadOptions(): Promise<ParcelAddOptions>;
};

export function parcelAddDeps(): ParcelAddDeps {
  return {
    loadOptions: async () => {
      const [parcels, customers] = await Promise.all([
        parcelRepository.findAll(),
        customerRepository.findAll(),
      ]);
      return {
        drafts: parcels.filter((parcel) => parcel.status === "draft"),
        customers,
      };
    },
  };
}
